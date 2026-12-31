# Desenhar com a caneta e virar partitura (demo)

## Por que

Hoje a caneta é tratada como mouse: em `leve/src/main.ts`, `noteClick` (linha 5386) põe uma nota a cada toque, e um risco não faz nada. O pedido é desenhar de verdade no tablet e ver o desenho virar partitura, numa demo para usuários, sem piorar o que está no ar e com a sessão nova trabalhando sozinha.

**Decisões do usuário (2026-12-28):**
- A pessoa escolhe como converter: **Automático** (mostra que está esperando) ou **Eu converto** (um botão, quando ela quiser).
- Tela feita com a skill impeccable e o 21st.dev, para ficar incrível.
- Primeira versão só com o essencial, muito bem feito.
- Aparelhos: iPad com Apple Pencil, Android com caneta, Windows com caneta, e tablet só com o dedo.
- Desenhar **e mover o que já foi feito** no mesmo modo, como no vídeo de referência, visto quadro a quadro (seção seguinte).
- Uma chave para alternar entre clicar e desenhar.
- Trabalhar sozinho: decidir pelo que está aqui, registrar a decisão, e interromper só por dúvida de verdade.
- Hostinger fica fora desta demo. O reconhecimento roda no aparelho e nada do que se desenha é enviado.

## O que o vídeo de referência mostra

Outro aplicativo, caneta num notebook Windows, 37 s, dois compassos escritos. Vale o comportamento; a aparência, as cores e o nome dele não entram no Melodraft.

1. **A cabeça da nota é só um tracinho inclinado**, não uma bolinha pintada. Ele faz primeiro os tracinhos do grupo, depois as hastes, depois as barras de ligação.
2. **Converte com um toque da caneta fora do compasso.** Não há espera. O compasso em que se escreve fica destacado.
3. **Corrigir a altura é imediato:** a caneta cai na cabeça da nota, ela muda de cor e segue a caneta. Sem segurar antes.
4. **Laço:** contorna quatro semicolcheias, elas ficam selecionadas, um toque no espaço vazio faz a cópia, e ele ajusta a altura de cada uma. Escreve o ritmo uma vez só.
5. Ligadura desenhada entre duas notas já impressas, inclusive de um compasso para o outro.
6. Pausa de semínima feita como um "S". Fusas com três barras.
7. **Quando não entende, pinta o compasso inteiro** e deixa em tinta só o que não entendeu. Ele desfaz e desenha de novo.
8. A música corre numa linha só, para o lado, com clave, armadura e compasso fixos à esquerda. A outra mão empurra a página.
9. O compasso em que se escreve tem **espaço vazio de sobra** à direita, sem pausas no caminho.

## O que a pessoa vai ver

- Uma chave de duas posições na barra de notas, sempre à vista: **Clicar | Desenhar** (Desenhar com selo "Beta"; pedido do usuário). No celular ela fica no lápis do alto, desde o L73.
  - **Clicar** é o de hoje, sem nenhuma mudança, e é como o app abre na primeira vez.
  - **Desenhar** liga a tinta. O app lembra a última escolha naquele aparelho.
  - Troca com um toque, a qualquer momento, sem perder nada: a tinta pendente é convertida, ou fica como dúvida.
  - No modo Clicar, na primeira vez que uma caneta toca a partitura, um aviso discreto conta que dá para desenhar. Aparece uma vez só.
- Ao ligar Desenhar, a partitura passa para a **vista contínua horizontal**, que o app já tem com a clave fixa à esquerda, e se aproxima até o espaço entre as linhas ter uns 14 px. Ao sair, a vista e o zoom voltam. Quem preferir a página pode trocar.
- **Compasso aberto:** o compasso em que se escreve fica destacado e ganha espaço vazio à direita, cobrindo as pausas automáticas. É só um desenho por cima: o arquivo não muda.
- **A caneta desenha; o dedo rola e dá zoom.** Sem caneta, um dedo desenha e dois rolam. Dois dedos que andam juntos só movem, e reto; o zoom pede uma pinça clara, e dá para travá-lo (L57). A palma é ignorada enquanto a caneta toca ou passa perto da tela, e logo depois; com o dedo, é o toque bem mais largo (L56). Depois de usada uma caneta, o dedo só desenha com “Desenhar com o dedo”, em Mais opções.
- **Barra da caneta**, flutuante, embaixo da partitura, só no modo Desenhar: `Automático | Eu converto` · **Converter** · Desfazer · mais opções (tempo de espera, lado da barra para canhotos, salvar desenhos).
  - **Automático** (como vem de fábrica): ao levantar a caneta, o contorno do botão Converter vai se completando por cerca de 1 s e a tinta clareia junto; no fim, vira notação. Um traço novo recomeça a contagem. Espera curta, normal ou longa. **O que está pela metade não converte:** tracinhos sem haste ficam esperando.
  - **Eu converto:** nada muda até tocar em Converter. O botão mostra quantos traços esperam ("Converter 6").
  - **Nos dois jeitos, um toque da caneta fora do compasso converte na hora**, como no vídeo; o botão Converter faz o mesmo. Escrever em outro compasso também converte o anterior no Automático; no "Eu converto", não.
  - O botão fica no mesmo lugar nos dois jeitos. A escolha é lembrada, e trocar no meio não perde tinta.
  - Notas recém-convertidas acendem por um instante, para a pessoa conferir. Com "reduzir movimento" ligado, a espera aparece só como texto.
  - **Tinta pendente nunca some calada:** ao tocar, salvar, exportar, imprimir ou voltar a Clicar, o app converte o que tem certeza e deixa o resto como dúvida. Ao trocar de partitura ou fechar a aba, avisa. Desfazer tira primeiro o último traço pendente.
- **Corrigir a altura sem trocar de modo**, também do que já estava impresso: a caneta cai na cabeça da nota e arrasta para cima ou para baixo. Pega na hora, a nota acende, toca o som e mostra a linha de destino. Com o dedo, segurar uns 250 ms antes, para não brigar com a rolagem.
  - Só pega quando o traço **começa em cima da cabeça**. Ponto, acidente, haste e ligadura começam ao lado e continuam sendo desenho. Zigue-zague sobre a nota apaga.
- **Tocar numa nota a seleciona** (com a caneta ou com o dedo), e o laço seleciona o grupo: a barra de notas, as Paletas e Propriedades agem ali, sem sair do Desenhar. Escrever de novo, ou tocar fora, solta a nota. Sem nada selecionado, os botões que mudam notas avisam "Toque numa nota primeiro e depois no botão." No celular, os botões aparecem enquanto há nota selecionada.
- **Laço:** contornar notas impressas com um traço fechado as seleciona, em qualquer aparelho e sem botão; o botão lateral da caneta também liga o laço. Com a seleção feita: tocar num espaço vazio **copia** para lá, arrastar para cima ou para baixo muda a altura de todas, e uma barrinha ao lado tem Duplicar e Apagar.
  - A cópia só entra onde há pausa que caiba; nunca apaga notas.
- Cada correção, cópia ou exclusão é um Desfazer.
- **Na dúvida, não inventa:** o compasso muda de cor, o que foi entendido vira nota e o traço duvidoso fica na tela, em outra cor, com até 3 opções para tocar ("Colcheia", "Semínima"...), ou apagar.
- Riscar por cima apaga; a borracha da caneta também. Um Desfazer desfaz uma conversão inteira.
- "Salvar meus desenhos num arquivo": grava os traços no aparelho, para o usuário mandar se quiser. É assim que se mede com letra de verdade, sem servidor.

**Reconhece:** semibreve a fusa, cabeça em tracinho ou em bolinha, acordes, bandeirolas e barras de ligação, pausas, ponto de aumento, ♯ ♭ ♮, ligadura de valor, riscar para apagar.
**Fora da demo, como desenho:** arrastar notas para outro tempo (o vídeo não faz isso; o laço que copia resolve), dinâmica, articulações, claves, armaduras, quiálteras (entram tocando na nota e usando os botões ou as Paletas), letra, tablatura, percussão, partes separadas. Nesses casos o botão fica desligado e diz por quê.

## Como construir

Tudo novo em `leve/src/ink/`, baixado só ao ligar o botão (como `findBar.ts`):

| Arquivo | Papel |
|---|---|
| `inkInput.ts` | Ponteiros: caneta, dedo, palma, borracha, `getCoalescedEvents` se existir |
| `inkLayer.ts` | Canvas da tinta por cima da página; segue rolagem e zoom |
| `inkRead.ts` | O reconhecedor, sem DOM, em unidades de espaço da pauta |
| `inkPlace.ts` | De símbolo a lugar: pauta, linha, tempo, altura |
| `inkWrite.ts` | Grava na partitura num só Desfazer |
| `inkMove.ts` | Pegar a cabeça da nota e mudar a altura; laço, cópia e exclusão |
| `inkBar.ts` | O compasso aberto: destaque e espaço vazio por cima da página |
| `inkWhen.ts` | Quando converter: a espera do Automático, o botão, a tinta pendente ao sair. Sem DOM, com relógio trocável nos testes |
| `inkPanel.ts`, `.css`, `inkTexts.ts` | Barra da caneta, opções na dúvida, textos nos sete idiomas |

**Pontos de ligação, os únicos no código atual:** em `main.ts`, uma saída antecipada nos ouvintes de `pointerdown/move/up/cancel` e nos `touchstart/touchmove` do desk quando o modo está ligado (linhas 4451 a 4500, 4881, 4952, 5151, 5480); o botão em `leve/index.html`; e o comando em `COMMANDS`.

**Reaproveitar:**
- `ScoreView.pointAt`, `pointOnPage`, `clientOf`, `layOver` e `setZoom` (`leve/src/scoreView.ts`) para as coordenadas.
- `askScore` (`main.ts:3677`) e a interface de plugins (`startCmd`, `newCursor`, `addNote`, `addRest`, `setDuration`, `accidentalType`, `tpc`) para escrever. **Não mexe no motor C++.** `doubtNotes.ts` é o modelo de script que lê posições.
- `continuousPanel` e a vista `view-mode-continuous`; `selectLasso` (o laço retangular de hoje) e as ações de copiar, colar e repetir a seleção do MuseScore.
- As ações `tie`, `put-note` e `remove-note`, que já existem.

**Altura e laço:** hoje o app não arrasta notas, então é código novo. As posições das notas à vista ficam em memória (script no estilo de `doubtNotes.ts`), para saber na hora se a caneta caiu numa cabeça. A altura segue a clave, a armadura e os acidentes, como no `put-note`. O laço vira uma seleção normal do motor, e copiar usa o copiar e colar dele, depois de conferir que o destino só tem pausas.

**Reconhecedor:** regras geométricas próprias, em TypeScript. Separa os traços em primitivas (cabeça em tracinho, cheia ou vazia, haste, bandeirola, barra, ponto, sinais), testa os agrupamentos possíveis e dá nota a cada um. A ordem dos traços é livre: tracinhos, hastes e barras podem vir em grupos, como no vídeo. A altura vem do centro da cabeça. Tracinho e linha suplementar se distinguem pela haste e pela distância da pauta. A pauta e o que cabe no compasso desempatam. Diferença pequena entre os dois melhores = dúvida. Não usar o conjunto HOMUS para ensinar nem no repositório: a cópia pública não traz licença.

**Converter muitos traços de uma vez** ("Eu converto"): o lugar de cada símbolo é calculado com a página como estava ao desenhar, antes de gravar qualquer nota, porque gravar muda o espaçamento. Depois grava da esquerda para a direita, tudo num só Desfazer.

**Regras de lugar:**
- Nota na coluna de um acorde existente entra nele. Num compasso com pausas, entra logo depois do que está à esquerda.
- O que não cabe no compasso, ou cai entre duas notas sem espaço, **não empurra nem apaga nada**: fica como tinta, com o aviso.
- Barra de ligação, bandeirola, ponto, acidente ou ligadura desenhados sobre notas já impressas mudam essas notas.

**Cada aparelho:**
- *iPad:* o Pencil também rola a página. Barrar com `preventDefault` em `touchstart/touchmove` quando for caneta; o foco fora de campos de texto evita o "Escrever à mão" do iPad.
- *Android:* mesma barreira, e o botão lateral da S Pen não abre menu durante o traço.
- *Windows:* `touch-action: none` no desk só no modo Desenhar, com a rolagem do dedo feita pelo app.
- Tratar sempre `pointercancel`: o traço cortado some, nunca vira nota.

## A tela (impeccable e 21st.dev)

**Ordem de trabalho:** ler `.claude/skills/impeccable/reference/craft-floor.md` e, no `DESIGN.md`, a parte "App surface" (o resto é da landing); buscar no 21st.dev com `find`; desenhar; ver o resultado nas telas da etapa 6; passar o código no `check` do 21st.dev e a auditoria da impeccable; corrigir tudo que acharem.

**Referências já escolhidas** (tirar a estrutura e o comportamento, e refazer em TypeScript e CSS puros; são peças de React):
- Seletor: [Segmented Control](https://21st.dev/@kuratlielia/components/segmented-control), a posição ativa desliza de um lado ao outro.
- Barra: [Toggle Group Animated Toolbar](https://21st.dev/@uiable/components/toggle-group-animated-toolbar) e [Image Editor Toolbar](https://21st.dev/@cnippet-dev/components/v-toolbar-3), ferramentas à esquerda e a ação principal à direita.
- Espera e "pronto": [Progress Ring Check](https://21st.dev/@henriquegpb/components/microkit-progress-ring-check), o contorno que se completa e confirma.
- Traço: [Velocity Ink](https://21st.dev/@isaiahbjork/components/velocity-ink), a espessura muda com a velocidade; com caneta, com a pressão.

**A cara é a do Melodraft:** os tokens de `leve/src/style.css` (`--jacket`, `--card`, `--rule`, `--hit`, `--ease`), cantos retos, Archivo, temas claro e escuro. O seletor parte do `.perc-modes` (`percussion.css`), que já existe.

**Onde mora o "incrível":** no traço que responde sem atraso, na tinta que se transforma na nota no mesmo lugar, na nota que gruda na caneta, no laço que copia, e na sombra que mostra onde vai cair. Nada de brilho, vidro ou enfeite na barra: ela fica sobre a música e não pode disputar com ela. Alvos de toque de 44 px; a barra não cobre a pauta em que se escreve (a página rola um pouco, se preciso).

## Etapas (um commit cada, com testes)

1. **Preparar:** ler `docs/LEVE.md` e este arquivo; `npm ci`; `bash tools/leve/setup.sh` (uns 35 min); rodar `npm test` e `npm run test:leve` **antes de mudar**, e guardar o resultado, o peso (`measure-app.mjs`) e capturas.
2. **Provar o caminho:** um script escreve e desfaz duas notas, um acorde, uma pausa, um acidente e uma ligadura; lê onde fica cada pauta, também vazia; copia uma seleção; e mostra o compasso aberto na vista contínua, medindo se cabe um compasso cheio de semicolcheias. Se a interface de plugins não bastar, usar as ações existentes. Só em último caso, uma leitura nova no motor, à parte.
3. **Tinta:** ponteiros, camada, zoom, palma.
4. **Reconhecedor**, com gerador de traços de vários "estilos de mão" e um conjunto separado, visto só no fim.
5. **Lugar, escrita, os dois jeitos de converter, altura e laço.**
6. **Tela:** a seção "A tela" acima, vista em 1600×1000, 820×1180, 1180×820 e 390×844, nos temas claro e escuro.
7. **Busca** (regra do `CLAUDE.md`): função nova em `askData.ts` e nas outras línguas, com os testes. Ensinar a IA de novo fica para antes do `main` e vai anotado como pendente.
8. **Publicar a demo, registrar e avisar.**

## Proteção do que já existe

- Nada vai ao `main` (um push lá publica sozinho). Nada de `npm run deploy:leve`, que é a produção.
- Com o modo desligado, o comportamento é o de hoje: teste novo garante que a caneta e o dedo fazem as mesmas ações de antes.
- Todos os testes antigos passam sem ser alterados. O que já falhava na etapa 1 é relatado, não escondido.
- Peso da primeira tela: no máximo +3 KB comprimidos. O resto só ao ligar.
- Se o módulo falhar, o modo se desliga e avisa; a partitura não muda.
- Não tocar em Hostinger, DNS, serviço do Converter nem `landing/`.

## Publicar a demo

Endereço: **https://teste.notavia.pages.dev**, o único endereço de teste do projeto (registro, L48). A demo substitui o teste da busca, que continua dentro dela por já estar no `main`.

1. Anotar a última publicação de produção e a de `teste`, para comparar e voltar atrás.
2. `npm run build:leve`, `check-pages-limits.mjs`, `tools/exposed/check.mjs`; tirar dos `.wasm` e do `MuseAudio.js` os caminhos da máquina.
3. Enviar pelo conector do Cloudflare: `upload-token` do projeto `notavia`, envio dos arquivos, e criar a publicação com **`branch=teste`**. Sem `branch`, vai para a produção. O código temporário não aparece em log nem em arquivo do Git.
4. Conferir: a demo abre e desenha no Chromium e no WebKit; `app.melodraft.com` responde igual e a produção é a mesma do passo 1.

Dizer aos testadores: o Converter não aceita arquivos nesse endereço, e as partituras guardadas ali não aparecem no app oficial.

## Como provar

- **Altura e tempo:** para cada linha e espaço, em claves e armaduras diferentes, a nota desenhada sai igual à do `put-note` no mesmo lugar (o MuseScore é o gabarito).
- **Reconhecedor, no conjunto separado:** do que ele converte, pelo menos 95% certo. O resto vira dúvida, nunca nota errada em silêncio. Relatar acerto, dúvida e erro por símbolo. **Abaixo de 95%, não publicar** e relatar.
- **A prova do vídeo:** um teste refaz a mesma sequência, com traços de caneta. Compasso 1: duas colcheias e quatro semicolcheias; toque fora; corrigir alturas; laço nas quatro, cópia, corrigir; duas semicolcheias e uma colcheia. Compasso 2: colcheia pontuada e duas fusas; ligadura vinda do compasso 1; duas fusas e colcheia pontuada; semínima e pausa. O `.mscx` tem de sair certo, e cada passo, desfazer. **Sem isso, não publicar.** Gravar esse teste em vídeo e entregar junto do link.
- **Altura e laço:** altura igual à do `put-note` na linha de destino; a cópia nunca apaga nota; Desfazer devolve o arquivo original. Cem desenhos ao lado de notas não movem nenhuma; cem pegadas na cabeça não deixam tinta.
- **Os dois jeitos de converter:** os mesmos traços dão o mesmo `.mscx` no Automático e no botão, inclusive uma linha inteira convertida de uma vez. No Automático, traço novo recomeça a espera. No "Eu converto", nada muda sem o toque. Trocar de jeito, tocar, salvar, exportar e sair do modo com tinta pendente não perde nenhum traço.
- **De ponta a ponta** (`tests/e2e/leveInk.spec.ts`, incluído em `leve/playwright.config.ts`): traços de caneta, dedo e mouse viram o `.mscx` esperado; Desfazer volta ao arquivo original; palma, dois dedos, `pointercancel`, risco que apaga, compasso cheio.
- `npm test`, `npm run test:leve` inteiro, e o mesmo código no branch `ci/caneta`, que testa no GitHub sem publicar.
- **O que não dá para provar na nuvem:** caneta física, sensação do traço e letra de verdade. Os números serão de traços gerados por código, e o relatório tem de dizer isso. A primeira prova real é o usuário, com um roteiro de 10 desenhos e o arquivo "Salvar meus desenhos".

## Riscos

| Risco | O que fazemos |
|---|---|
| Acerto cai com letra de verdade | Na dúvida pergunta; o arquivo de traços serve para corrigir; selo Beta |
| Quer desenhar e acaba movendo, ou o contrário | Só pega se o traço começa na cabeça da nota; a nota acende; um Desfazer |
| Falta espaço no compasso: o motor aperta as notas e enche de pausas | O compasso aberto, provado na etapa 2, antes de construir o resto |
| Automático converte um grupo pela metade | Tracinho sem haste espera; barra desenhada depois junta as notas já impressas; toque fora para quem prefere |
| Converte cedo demais | A espera é visível e recomeça a cada traço; tempo ajustável; ou "Eu converto" |
| Em "Eu converto", os erros só aparecem no fim, e o compasso vazio é estreito para muita nota | Notas convertidas acendem para conferir; o que não couber fica como tinta; um Desfazer; o Automático é o de fábrica |
| Opções demais na tela | Só a escolha e o botão à vista; o resto em "mais opções" |
| Ritmo no lugar errado | Nunca empurra nem apaga; um Desfazer |
| iPad ou Windows rola em vez de desenhar | Tratado por aparelho; confirmar com aparelho real antes de espalhar o link |
| Uma aprovação aparece no meio | Rede liberada antes e modo automático; quem mostra esses avisos é o aplicativo, então não dá para prometer zero. Se a publicação não puder ser feita, a sessão termina com tudo no branch e diz só esse passo |

**Só depois da demo aprovada:** `main`, arrastar notas para outro tempo, expressão e claves, ensinar a busca, e talvez guardar desenhos com permissão.

## Andamento

**As oito etapas estão feitas (2026-12-28), no branch `claude/modest-ptolemy-hmapdg`, e a demo está em https://teste.notavia.pages.dev** (prévia `teste` do Pages, publicação `fd901489`). Nada foi ao `main` nem à produção.

1. **Preparar.** Testes de antes: unitários, 1707 passam. Em `leve.spec.ts` já falhavam neste ambiente 3619, 5478, 17458 e 17557 (computador, tablet e celular), e 31 dos 44 do Converter.
2. **O caminho.** Escrever, ler o lugar de cada nota e copiar funcionam com os comandos que o motor já tinha: **nenhuma mudança em C++**.
3. **A tinta** (`leve/src/ink/inkInput.ts`, `inkLayer.ts`). A caneta desenha, o dedo move e dá zoom, a palma é ignorada com a caneta na tela.
4. **O leitor.** Com traços gerados por código, de "mãos" que ele não viu no ajuste, rodado uma vez só: 1.000 compassos, 8.320 sinais; **certo em 99,8% do que converte, pergunta em 1,7%, 16 errados**; o compasso mais lento, 364 ms. O mais fraco: acordes (447 certos, 28 perguntas, 9 errados) e fusas soltas (430, 9, 3). O mesmo autor escreveu as mãos do ajuste e as da prova: **com letra de gente o número deve ser menor**.
5. **Lugar, escrita, altura e laço.** `node tests/ink/check-ink.mjs height`: 1.519 lugares, a mesma nota desenhada, arrastada ou clicada. 100 traços ao lado de notas não moveram nenhuma, e 100 arrastos não deixaram tinta. Os dois jeitos de converter dão o mesmo arquivo, e desfazer devolve o de antes.
6. **A tela.** Barra embaixo, e "Clicar | Desenhar" na barra de notas. Conferida em claro e escuro, em cinco tamanhos e nas sete línguas. `check` do 21st.dev e `detect` da impeccable: nada a corrigir.
7. **A busca.** "Desenhar com a caneta" é uma função dela, com frases nas sete línguas e "Usar agora".
8. **Publicar.** Os 14 testes da caneta passam no Chromium contra o endereço publicado. No WebKit (WebKitGTK 2.52, no Linux; não é um iPad), um compasso de 6 notas entrou certo, sem erro. Os 1.064 arquivos no ar foram conferidos com os enviados, menos os 11 modelos do homr. O GitHub passou inteiro (execução 52277558114). A produção continua a de antes (`e38660a5`).

**Peso da primeira tela** (HTML, CSS e JavaScript, com gzip): de 164,1 para 165,8 mil bytes (+1,7; o limite era +3). O modo Desenhar tem mais 41,7 mil, baixados só quando alguém o liga.

**Decisões tomadas**

- Desenhar passa para a visualização contínua, e isso marca a partitura como alterada, como já acontecia ao trocar a visualização.
- Só a voz 1. O lado da haste desenhada não conta: quem decide é a gravura.
- A partitura não ganha compassos sozinha no fim.
- Desfazer uma conversão tira as notas e não traz a tinta de volta.
- A folha de escrita pode ficar por cima do compasso escrito seguinte.
- Começa na pauta de cima, no primeiro compasso com lugar.
- No celular, Desenhar fica no lápis (L73) e em Adicionar > Notas.
- Enquanto um texto é editado, "Clicar | Desenhar" sai: a barra de texto precisa da linha inteira no tablet.
- As pausas escritas à mão não são lembradas depois de recarregar a página: só contam como pausas comuns.

**Depois da demo (2026-12-28), a pedido do usuário:** tocar numa nota a seleciona (`select` em `inkMode.ts`; `ON_NOTES` em `main.ts`). Antes, o toque só soava, e um botão da barra tirava do Desenhar. Conferidos os 23 botões da barra que mudam notas, um por um, e a paleta de dinâmicas; dois testes novos em `leveInk.spec.ts`. O lápis e "Inserir por duração" continuam a levar ao Clicar. A dica de que a caneta desenha não aparece mais para quem já usou o Desenhar.

**Depois dos primeiros vídeos de um testador (2026-12-28):** o leitor era rígido demais, a ligadura em notas escritas não funcionava e o app não dizia o que não tinha entendido.

- **Gente com pressa** (`tests/ink/people.ts`, `node tests/ink/run.mjs measure 300 9000 --people`): haste de qualquer lado, cabeça não pintada, traço que para antes, acidente longe, mouse. Pessoas que não entraram no ajuste: o leitor de antes acertava 80,7% do que convertia e deixava 49,9% sem converter; o de agora, **97,8% e 8,5%**. Mãos caprichadas do conjunto separado (300 compassos): 99,80% e 1,67% antes, 99,76% e 1,47% agora. Continua a ser desenho **gerado por código**, não letra de gente. O mais fraco: ligaduras por cima de outros traços (24% sem converter; antes, nenhuma era lida).
- **Ligaduras** entre quaisquer duas notas, novas ou escritas, também começando em cima da cabeça, sem arrastar a nota. Duas notas seguidas da mesma altura: prolongamento; as outras: expressão.
- **Dobrado sustenido** (x) e **dobrado bemol**. Uma nota desenhada em cima de uma pausa toma o lugar dela.
- **O que não foi entendido** é dito com o nome do que falta (cabeça, haste, nota do acidente, lugar no compasso), só o traço em questão fica na moldura, e só ele se apaga. No Automático, depois de 3,5 s com a mão parada.
- **Refazer** ao lado de Desfazer (no celular, em "Mais opções").
- **A busca:** a explicação do Desenhar diz também pausas, acidentes e ligaduras, e "desenhar uma ligadura" o encontra, nas sete línguas. "Ligadura" sozinha mostrava primeiro "Inverter direção"; agora mostra a de expressão, com a de prolongamento ao lado.
- Publicado em `teste` (`3b27762b`); produção intacta (`e38660a5`).

**O sustenido que não pegava, e todos os outros símbolos (2026-12-28):** o testador fazia o ♯ de todo jeito e o app não lia. Eram quatro causas:

- O leitor comparava o ♯ com uma figura de proporção fixa. Agora o reconhece pelo que ele é: duas linhas em pé cruzadas por duas deitadas, de qualquer tamanho, inclinação e ordem. Com a mão parada, três linhas bastam.
- Com mais de 1 s entre os traços, metade do ♯ virava nota ou pausa. Agora o que parece um acidente começado junto de uma nota escrita **espera** o resto.
- Um traço que começava em cima da nota vizinha era tomado por "mover a nota" e sumia. Agora, perto de tinta que espera, ou se não move a nota, ele é desenho.
- Um acidente em cima da barra de compasso era dividido em dois.

O mesmo exame passou por todos os símbolos (`tests/ink/wild.ts`: cada um torto, grande, pequeno, tremido, em qualquer ordem; `node tests/ink/run.mjs wild 150 --from=9000`). Lidos certo sem perguntar, em desenhos que não entraram no ajuste, antes e agora:

| Símbolo | Antes | Agora |
|---|---|---|
| ♯ | 86% | 99% |
| ♭ | 60% | 99% |
| ♮ | 93% | 100% |
| dobrado ♯ | 93% | 100% |
| dobrado ♭ | 35% | 100% |
| ponto | 67% | 100% |
| pausas de colcheia, semicolcheia e fusa | 57%, 46%, 47% | 99%, 97%, 97% |
| pausas de semibreve e mínima | 78%, 92% | 88%, 97% |
| todos os 27 | 85,2% | 97,5% |

- **Devagar também:** a haste puxada de uma semibreve recém-escrita faz dela uma mínima (antes arrastava a nota); o colchete numa nota escrita passou de 80% a 99%; o primeiro gancho de uma pausa espera os outros.
- **Perguntas a menos:** uma pausa de semibreve ou mínima bem desenhada ainda era perguntada em 43% das vezes; agora, em 8%.
- **O custo:** em compassos muito cheios de gente com pressa, o acerto do que converte foi de 97,8% a 97,5% (sem converter, de 8,5% a 8,4%); mãos caprichadas, 99,72% e 0,96%.
- **O mais fraco agora:** pausa de semibreve (88%), semibreve achatada (91%) e pausa de semínima (93%). Quase sempre o app pergunta, não erra.
- **A busca:** conferida; nada muda, porque a função, o nome e o lugar são os mesmos.
- Publicado em `teste` (`ffa0a1ce`); produção intacta (`e38660a5`).

**Letra de músicos de verdade (2026-12-28)**

Os números de cima são de letra **simulada por código**, e enganavam: o conjunto HOMUS (100 músicos, 15.200 símbolos desenhados à mão numa tela; github.com/apacha/homus) mostrou que o leitor publicado acertava 56,3% dos desenhos de gente, e não 97,5%. Os músicos de número ímpar serviram para corrigir; os pares ficaram sem ser olhados e foram medidos **uma vez só**, com o leitor já pronto (4.200 desenhos):

| Símbolo | Certo, antes | Certo, agora | Pergunta ou espera | Errado |
|---|---|---|---|---|
| ♯ | 83,0% | 91,5% | 4,0% | 4,5% |
| ♭ | 76,9% | 91,0% | 3,0% | 6,0% |
| ♮ | 38,5% | 84,0% | 11,5% | 4,5% |
| dobrado ♯ | 54,0% | 92,0% | 8,0% | 0,0% |
| ponto | 74,0% | 92,5% | 6,0% | 1,5% |
| semibreve | 90,0% | 94,5% | 4,5% | 1,0% |
| mínima | 71,5% | 92,8% | 2,5% | 4,8% |
| semínima | 66,3% | 92,8% | 4,7% | 2,5% |
| colcheia | 57,3% | 93,5% | 4,3% | 2,3% |
| semicolcheia | 50,9% | 90,3% | 7,2% | 2,5% |
| fusa | 47,9% | 83,7% | 11,3% | 5,0% |
| pausa de semibreve ou mínima | 52,5% | 91,0% | 6,5% | 2,5% |
| pausa de semínima | 28,5% | 80,0% | 15,5% | 4,5% |
| pausa de colcheia | 38,5% | 87,5% | 8,0% | 4,5% |
| pausa de semicolcheia | 30,5% | 82,0% | 11,0% | 7,0% |
| pausa de fusa | 28,5% | 79,0% | 18,0% | 3,0% |
| **todos** | **56,3%** | **89,1%** | **7,4%** | **3,5%** |

- Do que o app converte, 96,2% está certo (antes, 92,6%). Nos músicos do ajuste o acerto é 89,3%: não decorou os desenhos.
- **O que mudou:** depois da leitura traço a traço, uma **segunda leitura** (`leve/src/ink/inkSingle.ts`) olha o símbolo inteiro, compara o quanto ele se parece com cada um e só escreve quando um deles é bem mais parecido. As pontinhas que a caneta deixa ao pousar e ao sair são cortadas (`trim`, em `inkShapes.ts`). Quando não dá para decidir, a pergunta traz respostas mais vezes.
- **O custo, nos simulados que não entraram no ajuste:** gente com pressa em compassos cheios, 97,5% → 96,9% do que converte; mãos caprichadas, 99,7% → 99,5%; cada símbolo sozinho e torto, 97,7% → 98,6%.
- **O mais fraco:** pausas de fusa (79%), semínima (80%) e semicolcheia (82%), fusa (84%) e ♮ (84%).
- **O que o HOMUS não prova:** são símbolos soltos, sem compasso cheio em volta, sem ligadura, barra nem acorde; os acidentes vieram sem a nota ao lado (a medida põe uma); e não há o tempo entre os traços.
- **Licença:** o conjunto não declara nenhuma. Os desenhos ficam fora do repositório e do app; só a ferramenta que mede está aqui: `node tests/ink/run.mjs homus <pasta>/HOMUS [--apart]`.
- **A busca:** conferida; nada muda, porque a função, o nome e o lugar são os mesmos.
- Publicado em `teste` (`06c5ba80`); produção intacta (`e38660a5`).

**Compassos inteiros de músicos de verdade (2026-12-28)**

O HOMUS só tem símbolos soltos. O conjunto MUSCIMA++ (50 músicos, páginas inteiras escritas no papel; github.com/OMR-Research/muscima-pp) deu a medida que faltava: compassos com acordes, barras, ligaduras e acidentes ao lado das notas. `tests/ink/muscima.py` tira os traços das imagens, e `tests/ink/pages.ts` mede; os acidentes, as pausas e as cabeças, que no papel são manchas, vêm dos traços do HOMUS. Os músicos ímpares serviram para corrigir; os pares só foram medidos no fim, e nada se ajustou por eles; a medida foi refeita depois de uma correção na pergunta e deu quase o mesmo (só compassos de uma voz, um em cada três: 644 compassos, 3.424 símbolos), com o leitor publicado antes e com o novo:

| | Certo, antes | Certo, agora | Errado, antes | Errado, agora |
|---|---|---|---|---|
| notas sob barra | 37,6% | 67,4% | 18,1% | 10,7% |
| notas com bandeirola | 61,4% | 76,0% | 20,5% | 9,8% |
| semínimas | 71,6% | 85,2% | 14,8% | 7,6% |
| mínimas | 69,0% | 86,0% | 16,0% | 10,0% |
| acordes de semínima | 36,6% | 63,4% | 43,7% | 23,9% |
| acordes sob barra | 43,3% | 66,7% | 40,0% | 25,6% |
| acordes com bandeirola (só 19) | 26,3% | 31,6% | 36,8% | 42,1% |
| pausas de semínima | 63,3% | 78,9% | 5,5% | 7,3% |
| pausas de colcheia | 61,1% | 80,0% | 9,4% | 7,8% |
| pausas de semicolcheia | 31,9% | 40,3% | 19,4% | 13,9% |
| ligaduras | 43,4% | 63,4% | 3,1% | 2,8% |
| **tudo** | **49,3%** | **71,1%** | **17,1%** | **10,8%** |
| **compassos sem nada a corrigir** | **29,3%** | **47,4%** | | |

- **O que mudou:** uma **leitura do compasso inteiro de uma vez** (`leve/src/ink/inkPage.ts`). Cada nota, pausa, acidente, ponto, arco e linha suplementar que os traços podem ser é uma hipótese com um custo, e vence o conjunto mais barato que explica toda a tinta. Ela trabalha junto com a leitura traço a traço (`together` e `choose`, em `inkRead.ts`): se as duas dizem o mesmo, vale; se uma não entendeu, vale a outra; se discordam, decide o que foi medido.
- **Símbolos soltos** (`withLeft`): o leitor já reconhecia, olhando o símbolo inteiro, muitas fusas, pausas curtas e ♮, mas não chegava a usar a resposta. HOMUS, músicos pares, medidos **pela segunda vez**: 89,1% → 90,2% certos, 7,4% → 6,3% de pergunta, 3,5% de erro nos dois. ♯ 91,5% → 94,0% (erro 4,5% → 2,5%); fusa 83,7% → 87,2%; pausa de semicolcheia 82,0% → 84,0%; ♮ 84,0% → 85,5%; pausa de fusa 79,0% → 80,5%, mas com mais erro (3,0% → 6,0%). **Não melhoraram:** ♭ (91,0% → 89,9%, erro 6,5%) e pausa de semínima (80,0%).
- **O custo, em simulados que não entraram no ajuste:** gente com pressa, 96,7% → 96,5% do que converte, com menos perguntas (7,8% → 5,1%); mãos caprichadas, 99,9% → 99,6%; símbolo sozinho e torto, 98,8% → 98,6%. O compasso mais lento da medida foi de cerca de 0,5 s para quase 1 s (com quatro medidas ao mesmo tempo na máquina).
- **O mais fraco:** acordes com bandeirola, pausas de semicolcheia dentro do compasso, acidentes colados a acordes e notas com várias linhas suplementares.
- **O que esta medida não prova:** foi escrito no papel, copiando música impressa, e a ordem dos traços não é a de quem escreveu. Quem desenha na tela, num compasso por vez, pode ir melhor ou pior.
- **Licença:** o MUSCIMA++ é CC BY-NC-SA 4.0. Serviu só para medir e corrigir; nenhum desenho está no repositório nem no app.
- **A busca:** conferida; nada muda, porque a função, o nome e o lugar são os mesmos.
- Publicado em `teste` (`fd60ff09`); produção intacta (`e38660a5`).

**Acordes, notas sob barra e pausas de semicolcheia (2026-12-29)**

Eram os que mais puxavam para baixo a medida dos compassos inteiros. Corrigido só com os músicos ímpares; medido no fim nos pares, em compassos deles que nunca tinham sido usados (`--apart --every=3 --of=1` e `--of=2`: 1.306 compassos, cerca de 7 mil símbolos), com o leitor publicado antes e com o novo:

| | Certo, antes | Certo, agora | Pergunta, antes | Pergunta, agora | Errado, antes | Errado, agora |
|---|---|---|---|---|---|---|
| **notas sob barra** | 71,6% | **91,8%** | 17,4% | 2,5% | 11,0% | 5,7% |
| **acordes sob barra** | 66,4% | **89,6%** | 22,4% | 4,5% | 11,2% | 6,0% |
| **acordes de semínima** | 61,2% | **72,8%** | 16,5% | 19,4% | 22,3% | 7,8% |
| **acordes com bandeirola** (só 40) | 45,0% | **60,0%** | 30,0% | 22,5% | 25,0% | 17,5% |
| **pausas de semicolcheia** | 58,6% | **79,6%** | 30,9% | 15,4% | 10,5% | 4,9% |
| notas com bandeirola | 74,2% | 78,4% | 16,5% | 14,7% | 9,3% | 6,9% |
| semínimas | 86,3% | 86,9% | 5,3% | 6,3% | 8,4% | 6,8% |
| pausas de colcheia | 83,0% | 82,2% | 8,4% | 12,2% | 8,6% | 5,7% |
| ligaduras | 68,6% | 80,2% | 28,6% | 16,7% | 2,8% | 3,1% |
| **tudo** | **74,3%** | **87,2%** | **15,4%** | **6,9%** | **10,3%** | **6,0%** |
| **compassos sem nada a corrigir** | **49,8%** | **63,7%** | | | | |

- Do que o app converte em compassos inteiros, 93,6% está certo (antes, 87,8%). **Ainda abaixo dos 95% do critério**; nos símbolos soltos passa (96,2%).
- **O que mudou:** cabeça pintada achatada ou alta é cabeça; o segundo gancho de uma pausa não é tomado pela bolinha do primeiro, e a pausa pode ficar na altura das notas; um risco que não chega à barra não é haste dela; a segunda cabeça de um acorde não vira bandeirola; os pesos de `inkPage.ts` foram ajustados um a um pelo computador, só aceitando o que melhora as duas metades dos ímpares sem piorar os desenhos com pressa; e a decisão entre as duas leituras (`choose`, em `inkRead.ts`) passou de regras escritas à mão a pesos medidos, validados sempre em músicos fora do ajuste. Era ela que mais perdia: a leitura do compasso já acertava mais do que o app usava.
- **Símbolos soltos (HOMUS, músicos pares, medidos pela terceira vez):** 90,2% → 89,5% certos, 6,3% → 7,0% de pergunta, 3,5% de erro nos dois. A perda é na fusa (87,2% → 82,0%), que agora é mais perguntada.
- **Simulados que não entraram no ajuste:** gente com pressa, 97,7% → 97,8% do que converte, com menos perguntas (4,7% → 4,1%); mãos caprichadas, 99,2% → 99,4%.
- **O mais fraco:** acordes com bandeirola (60%) e de semínima (73%), que ficam em pergunta uma vez em cada cinco.
- **Tentado e deixado de fora**, por aumentar os erros: perguntar só pela parte duvidosa de um trecho em vez do trecho inteiro.
- **O que esta medida não prova:** o mesmo de antes; foi escrito no papel, e não na tela.
- **A busca:** conferida; nada muda, porque a função, o nome e o lugar são os mesmos.
- Publicado em `teste` (`1e24db2b`); produção intacta (`e38660a5`). No ar, 61 dos 62 testes de tela passaram de primeira; o do dedo que escolhe uma nota achou um traço de tinta sobrando uma vez e passou nas 28 repetições seguintes. A causa não foi achada: se voltar, olhar.

**No `main`, como Beta (2026-12-29)**

- **No ar em produção desde 2026-12-29** (registro, L40g).
- O selo Beta, que já estava no botão, agora sai na língua do app, e a pessoa lê que o Desenhar ainda está em testes: na primeira vez, junto do que fazer, até o primeiro traço; uma vez, a quem já tinha desenhado; e ao passar o mouse no botão. No celular, o aviso "Modo normal" não cobre mais o botão.
- O endereço de teste não foi publicado de novo: lá falta só isto.
- **A busca:** os modelos foram ensinados a achar o Desenhar, nas sete línguas (`docs/LEVE-REGISTRO.md`, L53). A explicação já dizia "Está em teste e pode errar alguma nota", nas sete línguas.

**A prova da IA (2026-12-29): vale a pena, e ainda não está no app**

Pergunta: uma IA pequena, junto com o leitor de regras, diminui o que a pessoa tem de corrigir? Feita fora do app, só neste branch (`tests/ink/ia/`, com o passo a passo em `LEIA.md`).

- **O que é:** uma rede de 631 mil pesos (0,67 MB, JavaScript puro) que diz o que é cada traço e quais andam juntos; as notas são montadas com isso. Se ela e o leitor concordam, ou se é provável que um dos dois esteja certo, escreve; se não, pergunta.
- **Treino:** 50 músicos do HOMUS e 25 do MUSCIMA++ (os ímpares), mais pessoas simuladas. Só com papel ela ia muito mal na tela (9% dos compassos limpos nas pessoas apressadas).
- **Prova, uma vez só, com o ajuste congelado antes:** os 25 músicos pares do MUSCIMA++, com símbolos dos 50 pares do HOMUS; cada modelo só lê páginas de música que não viu; 1.950 compassos.

| | Leitor | Leitor + IA | Meta |
|---|---|---|---|
| Compassos sem nada para corrigir | 63,0% | **76,9%** | 75%: passou |
| Do que converte, certo | 93,2% | **95,6%** | 95%: passou |
| Erro silencioso | 6,3% | **4,3%** | 4%: **não passou, por 0,3** |
| Pergunta | 6,8% | 2,3% | - |

- Melhorou nos 25 músicos, um por um. Acidentes, nas notas lidas: 86,9% → 94,6%. Pausa de semicolcheia: 76,5% → 79,5%, a que menos ganhou. Acordes com barra: 87,5% → 90,6%; de semínima: 73,6% → 85,6%; com bandeirola: 54,2% → 79,7%.
- **Pior que o leitor:** semibreve (90,0% → 85,7%, n=70) e acorde de mínimas (65,2% → 60,9%, n=23).
- **Símbolos desenhados na tela por gente de verdade** (HOMUS, músicos pares, postos lado a lado em 400 compassos): limpos, 41,5% → 57,0%; erro silencioso, 11,4% → 8,3%, ainda alto.
- **Letra simulada que não entrou no treino** (`handsApart.ts`): compassos limpos, 86,5% → 85,3%; erro, 0,7% → 2,2%. **Piorou.** Os erros dela foram vistos uma vez no ajuste, então ela já não conta como separada.
- **Perguntando um pouco mais** (`--t=0.6`): 75,2% limpos e 3,8% de erro, dentro de todas as metas. Mas isso foi visto **depois** da prova: é uma pista, não um resultado.
- **Velocidade**, no Chromium com o processador 4 vezes mais lento: 0,2 s no compasso do meio, 0,9 s nos 5% maiores, 2,1 s no maior. Precisa rodar fora da linha da tela (worker). Não foi medida em celular de verdade.
- **O que falta para ir ao app:** corrigir a piora na letra simulada; ler nota nova ao lado de nota já escrita e desenho pela metade (a prova é de compasso inteiro, terminado); o worker; e uma prova nova, com traços de pessoas na tela, porque os músicos guardados já foram usados.
- **Licença:** o usuário disse em 2026-12-29 que os autores do MUSCIMA++ e do HOMUS autorizaram o uso. O texto das autorizações não foi visto aqui: guardar por escrito, e conferir que cobre distribuir o modelo treinado. Se for ao app, dar o crédito aos dois. Os desenhos e os modelos continuam fora do repositório.
- **A busca:** conferida; nada muda, porque nada mudou no app.

**A última rodada (2026-12-29), refeita por erro no material de treino.** Na primeira tentativa, a IA perdia os acidentes nos compassos montados com traços de tela (certos: 47%, contra 88% do leitor). Causa: em `homusMeasures.ts`, um símbolo posto depois de notas sob barra recebia o número do último símbolo delas, e 61% dos sustenidos e bequadros e 75% dos bemóis eram ensinados como barra, haste ou outra coisa. Corrigido, com uma trava que para o gerador se dois símbolos dividirem um número. O conjunto de medida não mudou. A outra queda, na letra simulada separada (86,5% → 81,0%), é real: a cabeça feita com uma volta só é lida como mínima. Não ajustar olhando para ela, ou a medida deixa de valer.

**A página das pessoas (2026-12-29):** https://teste.notavia.pages.dev/desenhar/, dez compassos para copiar (`tests/ink/ia/pagina/`), prévia `teste`. Uma nova publicação no endereço de teste tem de levar os quatro arquivos de `/desenhar/` junto, ou a página sai do ar.

**Tela preta num tablet Android (relato e vídeo de 2026-12-29, corrigido no teste).** No Chrome de um tablet, no endereço de teste, a área da partitura ficava preta assim que a caneta tocava para desenhar, e a barra continuava visível por cima. Recarregar limpava até o próximo traço. Não era o zoom nem versão antiga: era o canvas do traço (`inkLayer.ts`), do tamanho da área toda, criado com `desynchronized: true`, um modo de baixa espera que o Chrome pede para não ter nada por cima. Aquele aparelho o pinta opaco. No iPhone 14 com Safari não acontecia, e no Chromium daqui não se reproduz. Correção: canvas comum, que só existe na tela enquanto se desenha. **Não voltar a usar `desynchronized` aqui.** Publicada só no endereço de teste (`71bd7acb`). Falta confirmar no tablet de quem relatou. Na `main` desde 2026-12-29, para a próxima publicação. A busca foi conferida: nada muda, porque nada mudou de nome, lugar ou uso.

**A última rodada da IA: parada (2026-12-29).** Meta combinada antes: 75% dos compassos limpos e no máximo 4% de erro silencioso; se não passasse, parar. Nas páginas dos músicos do ajuste, a IA com o leitor deu 70,1% e 4,1% (o leitor de então, sozinho: 54,8% e 8,3%, na mesma régua). Não passou. **Não entra no app, e não se treina de novo** sem traços novos, de pessoas na tela. Muito do que ela ganhava era a altura das notas fora da pauta, que a régua contava errado e o leitor agora lê (abaixo).

**O segundo vídeo do testador (2026-12-29).** O que ele fez e o app não entendia, e a causa:

| O que ele fez | Causa | Correção |
|---|---|---|
| Nota abaixo da pauta, com cabeça em tracinho cruzando a linha | A altura saía da posição no papel, não das linhas desenhadas | `inkTidy.ts`: a altura segue as linhas suplementares |
| Pausa de mínima em caixinha | A caixa era lida como semibreve ou haste | `squared` em `inkRead.ts` e `inkSingle.ts`; `settleRests`: pausa inteira num compasso com mais coisas é a de mínima |
| Segunda ligadura lida como pausa de colcheia | O arco sobre notas sob barra não era visto como arco | `spans` em `inkLook.ts` |
| Colcheia com bandeirola na linha suplementar | A bandeirola era tomada por linha | `inkTidy.ts` |
| "Tá difícil de apagar", a lixeira não respondia | Logo depois da caneta, o toque nos botões era tomado por palma | `inkInput.ts`: o toque num botão da caneta sempre vale |

- **Os casos dele**, em 60 versões tremidas de cada um: ligaduras 55% → 95%; caixas 58%, 3% e 75% → 100%, 97% e 83%; pausa em caixa aberta 0% → 95%; linhas suplementares 0% → 82% (13% ainda erradas: a cabeça que passa da última linha); colcheias ali 0% → 98%.
- **A régua dos compassos de músicos de verdade estava errada:** a altura das notas fora da pauta era tirada da posição no papel. Agora sai das linhas suplementares ligadas a cada nota (`muscima.py`), e os próprios músicos concordam com ela em 96,6%. **Os números de antes (63% a 94%) não se comparam com estes.** Na régua certa, nos 25 músicos nunca usados no ajuste (um quarto dos compassos): certo 75,5% → 85,9%; errado sem avisar 17,6% → 6,7%; compassos limpos 47% → 64%. Nos do ajuste: 77,6% → 85,6%, 15,2% → 7,5% e 47% → 60%.
- Pequena perda nas pessoas simuladas: 97,1% → 96,9%.

**O compasso desenhado (2026-12-29), a pedido do usuário.** Terceiro jeito de converter, **"Por compasso"**: a pessoa escreve quanto quiser, desenha a barra, e só então vira partitura.

- **O compasso fica do tamanho escrito.** Se não bate com a fórmula, o app pergunta, sem decidir: mudar a fórmula daqui em diante, só este compasso, ou completar com pausas. Com música depois, ou no primeiro compasso (anacruse), "Só este compasso" vem antes. 3/4 ou 6/8: pelas barras de ligação de três.
- **Vale nos três jeitos:** a barra desenhada num compasso cheio some; num incompleto, pergunta quando a mão para. O que está à direita da barra passa para o compasso seguinte. No último compasso, nasce mais um.
- **A fórmula à mão** no começo de um compasso vazio (número sobre número, C e C cortado). Se há dúvida, pergunta qual é.
- **Onde:** `inkFrame.ts` (barra e fórmula nos traços), `digits` em `inkGlyphs.ts`, `frame`/`close`/`goOn` em `inkMode.ts`, ordens `size`, `meter` e `next` em `inkWrite.ts`, `open` e `cap` no papel e no lugar.
- **Medido** (`node tests/ink/run.mjs frame <HOMUS> --apart`, 50 músicos nunca usados no ajuste): barra vista em 93,9% e nenhuma falsa em 800 compassos; fórmula certa em 92,3%, trocada por outra em 0,5%, nenhuma falsa. O pior é o C cortado (82,5%, o resto não é visto).
- **Cuidado no motor:** depois de mudar a fórmula ou o tamanho, o layout é refeito inteiro (`doLayout(0, -1)`). De um trecho só, o motor trava: os compassos são outros.
- **De fora:** clave e armadura à mão, ritornelo e barra dupla.

**Publicado no endereço de teste em 2026-12-29** (`c9f6a008`, com os quatro arquivos de `/desenhar/`): as correções do segundo vídeo, o compasso desenhado e a borracha.

**No ar em app.melodraft.com desde 2026-12-29, 21:34** (registro, L53c): as correções do segundo vídeo, "Por compasso", a barra e a fórmula desenhadas e a Borracha, pedidas pelo usuário antes da resposta do testador. Na junção com a versão leve, o `follow` de `inkMode.ts` ficou com os dois lados: o compasso aberto tem a largura de quem escreve, e ao ligar o Desenhar a pauta vem para cima da dica. O endereço de teste não foi publicado de novo: lá faltam esse ajuste do celular, os textos em alemão com "Sie" e as frases novas da busca. A página `/desenhar/` de lá é igual ao molde daqui.

**A Borracha (2026-12-29):** botão na barra da caneta. Ligada, todo traço apaga: a tinta na hora, a nota escrita ao soltar. No celular, os três jeitos de converter viraram um botão com menu, para ela caber.

**A busca:** conferida. A explicação do Desenhar conta a barra desenhada e a borracha, nas sete línguas, com frases novas no dicionário e nas listas de ensino. O modelo não foi ensinado de novo. Medida antes e depois em cada língua: nada piorou na lista mostrada. Menus, paletas e lugares não mudaram. No L53c entraram também os nomes dos botões, "Por compasso" e "Borracha", que não o achavam.

**Mover sem dar zoom (2026-12-29, L57), pedido de um usuário:** "ele só quer ir para os lados para ver e parece que toda hora está dando zoom".

- **O gesto** (`leve/src/twoFingers.ts`, o mesmo dentro e fora do Desenhar): o zoom só começa quando a distância entre os dedos muda 28 px, mais do que a mão andou, e, se um dedo está parado, por 60 ms. Começa em 1, sem pulo. Os limites saíram de mãos simuladas (`tests/ink/twoHands.ts`); os números estão no registro, L57. **Falta sentir isso numa mão de verdade.**
- **Reto:** até 35 graus fora, o movimento vai só para o lado (ou só para cima e para baixo). Vale também para o dedo que rola no Windows.
- **Travar o zoom:** botão na barra; no celular, em Mais opções, com um cadeado pequeno no botão. Fica guardado no aparelho. Travado, também a pinça do trackpad e o Ctrl com a roda não dão zoom, e a barra diz por quê.
- **Mais opções > O que os dedos fazem** repete a explicação dos gestos.
- **O segundo dedo no meio de um traço** não mexe mais a página: antes, depois de 0,45 s, ela andava e dava zoom por baixo do desenho.

**A mão que se apoia (2026-12-30, L56).** A palma não tira mais o traço do dedo nem aperta os botões da barra enquanto se escreve. A barra pode ficar em cima. Com a pauta menor que 5 px entre linhas, a partitura se aproxima. "O que dá para desenhar" está em Mais opções. A lista inteira da auditoria: registro, L56.

**O que ele não lê é perguntado (2026-12-30, L56b).** Um "p", uma clave ou uma letra viravam nota sem pergunta. Agora, depois de ler, `leve/src/ink/inkOthers.ts` olha de novo cada nota e diz quanto aquilo parece outra coisa. Se parece, a tinta fica e aparece a pergunta de sempre: "Foi isto que você desenhou? Claves, dinâmicas e textos ficam nas Paletas.", com o que foi lido como resposta, em um toque, e a lixeira. Quando são vários pedaços juntos (uma palavra), é uma pergunta só, sem resposta para escolher. **As pausas não são olhadas de novo:** o que ele lê como pausa continua sendo escrito.

Como decide: cem árvores pequenas (`inkOthersTrees.ts`, feitas por `tests/ink/othersFit.py`) sobre a forma dos traços e a semelhança com desenhos nossos. Os desenhos das coleções não vão para o app.

O que virava nota ou pausa sem pergunta, na prova (pessoas que não entraram no ajuste). As duas colunas do meio são tentativas que não ficaram:

| Desenho que não é nota nem pausa | Antes | Notas e pausas, árvores juntas | Pausas com árvores próprias | **Só as notas (o que ficou)** |
|---|---|---|---|---|
| Todos (4514) | 58,4% | 10,0% | 11,3% | **21,9%** |
| Clave de sol | 49,0% | 0,0% | 0,0% | **1,0%** |
| Clave de fá | 74,5% | 14,5% | 12,0% | **63,5%** |
| Clave de dó | 54,0% | 8,0% | 11,0% | **39,5%** |
| "p" / "f" | 76,7 / 66,7% | 8,3 / 10,0% | 6,7 / 11,7% | **8,3 / 15,0%** |
| Duas letras (mf, mp...) | 74,4% | 7,2% | 7,2% | **12,2%** |
| Acidente solto | 53,6% | 15,2% | 18,0% | **33,4%** |
| Número / letra | 55,3 / 75,2% | 12,7 / 14,5% | 15,3 / 13,9% | **18,0 / 20,6%** |
| Maiúscula / palavra | 65,2 / 72,7% | 12,4 / 7,7% | 12,4 / 9,7% | **14,3 / 14,0%** |
| Rabisco | 39,7% | 22,3% | 25,0% | **34,7%** |
| Em páginas reais: dinâmicas / palavras | 58,5 / 75,2% | 5,1 / 4,5% | 5,4 / 5,0% | **11,9 / 6,4%** |
| Em páginas reais: clave de sol / fá / dó | 37,1 / 91,3 / 62,2% | 6,3 / 23,9 / 10,2% | 6,8 / 36,2 / 14,3% | **20,0 / 85,5 / 32,7%** |

As pausas em páginas reais, certas e (perguntadas):

| | Antes | Árvores juntas | Árvores próprias | **Só as notas** |
|---|---|---|---|---|
| Semínima, prova de antes (98) | 86,7% (6,1%) | 80,6% (15,3%) | 84,7% (9,2%) | **86,7% (6,1%)** |
| Colcheia, prova de antes (174) | 85,1% (10,9%) | 82,8% (13,8%) | 83,9% (12,1%) | **85,1% (10,9%)** |
| Semínima, compassos novos (210) | 82,4% (11,9%) | não medida | 81,0% (13,3%) | **82,4% (11,9%)** |
| Colcheia, compassos novos (376) | 80,3% (12,5%) | não medida | 78,7% (15,2%) | **80,3% (13,3%)** |

O resto do que ele já lia, com o que ficou:

| | Certo | Perguntado | Errado |
|---|---|---|---|
| Símbolos soltos (4200) | 89,5 → 89,4% | 7,0 → 7,3% | 3,5 → 3,3% |
| Compassos de mãos simuladas (2507) | 99,64%, igual (do que virou música) | 1,36%, igual | |
| Pessoas que não ligam para as regras (2646) | 96,91 → 97,25% (do que virou música) | 4,57 → 4,96% | |
| Páginas reais, prova de antes (3490) | 88,4%, igual | 6,1 → 6,2% | 5,5 → 5,4% |
| Páginas reais, compassos novos (6950) | 85,4%, igual | 7,1 → 7,3% | 7,5 → 7,3% |

A maior queda de um grupo é a semibreve nos compassos novos: 1 de 46 (91,3 para 89,1%). As outras são de até 0,5 ponto.

**A prova foi lida três vezes.** A primeira mostrou a perda nas pausas. A segunda foi porque a regra das pausas mudou, ajustada só no conjunto de ajuste e fechada antes de ler. A terceira só mede o que ficou: tirar as pausas já estava combinado se a segunda não chegasse à meta (1 ponto de perda, 2 de perguntas), e nada foi ajustado depois. Para as pausas valem mais os **compassos novos**: os dois terços das páginas daquelas 25 pessoas que a primeira leitura não abriu. Não há pessoas novas: as 50 da coleção já estão no ajuste ou na prova.

**O que ainda passa:** quase toda clave de fá (vira pausa de colcheia) e parte das de dó, dos acidentes soltos e dos rabiscos (viram pausas); um "p" com a forma de uma mínima de haste do lado errado; um "o" (é uma semibreve).

As coleções, fora do Git: HOMUS (claves), UJI Pen Characters 2 (letras e números, CC BY 4.0), Quick, Draw! (rabiscos, CC BY 4.0) e MUSCIMA++ 2.0 (páginas, CC BY-NC-SA). Para medir: `node tests/ink/run.mjs strangers <pasta> [--apart]`.

**Falta**

- Na mão de verdade: os limites da palma com o dedo (64 px e 2,2 vezes, em `inkInput.ts`) e se a barra deveria vir em cima no tablet.
- O que é lido como pausa e não é, sobretudo a clave de fá (L56b, acima): sem tirar acerto das pausas de verdade.
- Confirmar com o testador, no tablet dele, as correções do segundo vídeo e a tela preta (no vídeo de 12:21 ele amplia até 405% sem ela aparecer).
- Testar com caneta em compassos de verdade, no iPad e no Android, e medir de novo com esses traços.

**Os testes:** `tests/e2e/leveInk.spec.ts` (`INK_URL=<endereço>` testa um site publicado; `INK_VIDEO=<pasta>` grava as imagens do teste de referência), `tests/unit/leveInk.test.ts` e `tests/ink/`.
