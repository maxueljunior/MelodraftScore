# Plano: a versão leve do Melodraft

Até 2026-12-16 o projeto se chamava Notavia. Pedido do usuário em 2026-11-15. O protótipo (o MuseScore Studio inteiro em WebAssembly, com o Qt) é pesado: demora para abrir, usa memória demais, a interface não dá para redesenhar, e cada mudança custa um build longo. A versão leve tem de ter **as mesmas funções do protótipo**, com outra construção.

**Roda sozinho com `/leve`**: um agente novo por item da "Fila" (modelo: regra 9). Só este arquivo precisa ser lido inteiro. `docs/PARIDADE.md` e `docs/EVIDENCE.md` são do protótipo: procure neles só o trecho de que precisar.

## Como ela é feita

Três peças:

1. **O motor**: o código de notação do próprio MuseScore Studio 4.7.6 (`src/engraving`), compilado para WebAssembly **sem o Qt**. Ele abre o arquivo, calcula a página e as edições, e devolve o que desenhar. Fica em `tools/leve/engine/`. Por isso a gravura e os `.mscz` são os mesmos do protótipo. O código de cada importador, exportador e o de tocar fica numa parte à parte (`leve_engine.<parte>.wasm`), baixada só quando usada: `tools/leve/split-engine.mjs` divide o motor depois de cada build, e um formato novo entra na lista `PARTS` de lá.
2. **A página**: a interface inteira em TypeScript e HTML, desenhada com a skill impeccable. Ela desenha num canvas os comandos do motor (`leve/src/draw.ts`). O app fica em `leve/` (Vite próprio); o motor roda num worker (`leve/src/engine.worker.ts`, chamado por `engineStart.worker.ts`).
3. **O som**: o motor de áudio que o protótipo já usa (`MuseAudio.js`, separado do app), reaproveitado com dois patches de memória (`tools/leve/engine/patches/audio/`). Roda num AudioWorklet e conversa direto com o worker do motor, com as mensagens do próprio MuseScore (`tools/leve/engine/leveplayback.cpp`, `leve/src/audio.ts`). Ele e a fonte de som só são baixados no primeiro Tocar.

O código antigo com Verovio (`src/`) fica guardado como está; nada é apagado (decisão de 2026-11-05). A versão leve não o usa: o desenho nunca seria igual.

## Regras

1. **Mesmas funções, desenho próprio** (decisão do usuário em 2026-11-15). Os menus, os nomes e os atalhos são os do MuseScore Studio. A aparência é do Melodraft, feita com a impeccable, pensada desde o começo para computador, tablet e celular. Não copiar a tela do Qt.
2. **"Igual" se prova comparando.** A música tem de sair igual à do protótipo: mesmas posições na página, mesmo arquivo salvo, mesmo resultado de cada ação. Compare com o protótipo (`npm run dev:wasm`, quando houver o build) ou com resultados gravados em `tests/fixtures/`. Diga no relatório o que foi comparado e o que só seguiu o código-fonte.
3. **Decidir sem perguntar.** Numa escolha técnica ou de desenho, siga o código do MuseScore, a recomendação da impeccable e os padrões já usados aqui, escreva a decisão na seção do item em `docs/LEVE-REGISTRO.md` e siga. Só devolva **PRECISA_DO_USUARIO** para: conta, senha ou pagamento; apagar trabalho já feito; tirar uma função do escopo; ou uma escolha de produto que mude o que o usuário vai ver de forma que ele não pediu.
4. **Skill impeccable** (`.claude/skills/impeccable/SKILL.md`) em todo trabalho de interface. É tela de uso (modo Operate): clareza, padrões conhecidos, teclado e toque. Antes de editar interface, ler `reference/craft-floor.md`. Conferir pelo resultado desenhado, em 1600×1000 (computador), 820×1180 (tablet) e 390×844 (celular). **Nenhum defeito vai adiante** (decisão do usuário em 2026-12-06): todo agente pode mudar o que for preciso, com a impeccable, e corrige no próprio item cada aviso do gancho da impeccable nos arquivos que tocar (também os de autoria desconhecida) e cada defeito que achar; só silencia um aviso que for falso, com o motivo.
5. **Leve é requisito, e se mede.** Todo item que muda o que a página baixa ou guarda na memória registra na seção do item em `docs/LEVE-REGISTRO.md`: o tamanho baixado (comprimido) e a memória com `tests/fixtures/canvas/triumph.mscz` aberta. O que não é preciso para a primeira tela é baixado depois (por exemplo, as fontes de música que a partitura não usa).
6. **Mudanças no código do MuseScore são patches** em `tools/leve/engine/patches/` (aplicados por `tools/leve/setup.sh`), pequenos e com o motivo. O código novo do motor fica em `tools/leve/engine/`. Tudo é GPL-3.0, como o resto.
7. **Um item por agente, um commit por item**, com os testes passando, só dos caminhos do item. Na nuvem, push do branch da sessão depois do commit. No computador do usuário, sem push. **Um push no `main` publica sozinho** (`docs/PUBLICAR.md`): trabalho inacabado ou sem os testes passando vai para um branch `wip/...`, nunca para o `main`. Antes de todo push no `main` que mude o app, o mesmo código passa inteiro num branch `ci/...` (uns 22 min, sem publicar), e antes de cada push, também esse, `npm run check:exposed` aqui. O `test:linux` é reserva: com o GitHub fora do ar, ou para investigar aqui o que falhou lá. Não mexer em `landing/`, nem em `tools/engine-probe/`. O branch de trabalho é o `main` (decisão do usuário em 2026-12-16; antes, `paridade`).
8. **Orçamento por item**. Um item fecha quando o critério de "pronto" dele é atendido, não quando tudo ficou perfeito. O que sobrar vira item novo na fila, com os números medidos, e o agente segue. Três tentativas sem avanço no mesmo problema: BLOQUEADO, com o que foi tentado. Não ler arquivos grandes inteiros, não recompilar sem motivo (cada build do motor custa minutos), e não refazer o que um commit anterior já fez. Igualar um detalhe ao MuseScore além do que o item pede não é do item.
9. **Qual modelo faz o quê** (decisões do usuário de 2026-11-15 a 2026-12-23; o histórico: registro, L23o6). Cada item da fila traz a marca. **[Opus]** é o padrão: trabalho bem especificado, que se confere por teste, medida ou captura. **[Fable]** é o crítico: onde um erro fica escondido e sai caro depois (código C++ novo do motor que decide se a música sai igual, a ligação com o motor de áudio, um desenho de base que todo o resto vai usar). **[Sonnet]** é o bem definido, de pouca superfície e com prova pronta (auditorias, diálogos e telas em TypeScript). Quem cria um item marca por esse critério; na dúvida, [Opus]. **O que roda:** [Opus] e [Fable] no Opus 5.5 (o Fable não é usado), [Sonnet] no Sonnet 5.5, no esforço que a marca diz (`[Opus, high]`) ou, sem ele, no medium; no high, os [Fable]; toda retentativa depois de BLOQUEADO, um nível acima (até o max). Um item [Sonnet] BLOQUEADO volta como [Opus]; um [Opus] BLOQUEADO duas vezes sobe para [Fable] uma vez.
10. **Escrever pouco e simples, e no lugar certo.** Este arquivo é lido inteiro por todo agente, então tem de continuar curto (menos de 25 KB). Ao terminar um item: tire o item da "Fila"; em `docs/LEVE-REGISTRO.md` acrescente o nome dele à lista "Feitos" e, no fim, uma seção do item com o que ficou pronto (duas ou três linhas), as medidas e as decisões tomadas; e em "Onde estamos" só corrija a linha que deixou de ser verdade. Itens novos entram na "Fila" em até três linhas. Medidas longas vão em `docs/EVIDENCE.md`, seção "9. The light version" (em inglês). Português simples.
11. **Mudou o app, confira a busca** "O que você quer fazer?" (regra do usuário, 2026-12-26): toda alteração que tenha impacto nela exige conferir tudo e ver se falta algo na IA. A lista: `tools/leve/busca/LEIA.md`, "A cada mudança no app".

## Como preparar e testar

- **Preparar** (uma vez por máquina ou sessão nova, cerca de 35 minutos): `bash tools/leve/setup.sh`. Baixa o compilador (Emscripten 4.0.7), o MuseScore 4.7.6, o HarfBuzz e a zlib para `.cache/leve/` (fora do Git) e compila o motor e o motor de áudio. Rodar de novo é rápido.
- **Recompilar o motor** depois de mudar `tools/leve/engine/`: `bash tools/leve/setup.sh` de novo (só recompila o que mudou, e divide o motor em partes de novo). As ferramentas e a página usam as partes em `.cache/leve/engine/split/`.
- **Comparar dois motores**: `node tools/leve/compare-engines.mjs <pasta do motor de antes>` abre 2437 arquivos (os do MuseScore e os dos importadores; no Docker) nos dois e compara os comandos de desenho byte a byte.
- **Ver uma partitura desenhada**: `node tools/leve/render.mjs <arquivo.mscz> <pasta de saída> --png [--pages N]`: os comandos de desenho de cada página (`page-N.json`), uma imagem (`page-N.png`) e uma linha com tempos e memória.
- **A página (app leve)**: `npm run dev:leve` abre em http://localhost:5174. `npm run build:leve` gera `dist-leve/` (o app em `assets/`; o motor, os dados e o resto em `v/<código do conteúdo>/`, L29), para qualquer servidor estático; `npm run preview:leve` a serve com Brotli em http://127.0.0.1:4174; `npm run iphone:leve`, em https para a rede local, e `#medir` no endereço mostra as medidas na tela (L7i); `npm run pages:leve`, como no Cloudflare Pages (todos com os cabeçalhos de `leve/public/_headers`; o que a CSP de lá bloquear também falha nos testes, L19), e `npm run deploy:leve` publica lá (L8).
- **Menus do app**: `node tools/leve/menus.mjs` escreve `leve/src/menuData.ts` e `leve/src/actionData.ts` a partir do código do MuseScore em `.cache/leve/ms/` (menus, títulos, atalhos e a tradução em português) e `leve/src/locales/<código>.data.ts` (os textos do MuseScore nos outros idiomas); `--check` só confere se estão em dia. Sem o motor, `bash tools/leve/setup.sh source` baixa só esse código (também no Windows).
- **Medir a página**: `node tools/leve/measure-app.mjs [partitura.mscz ...]` (depois do `build:leve`): o que a página baixa com Brotli (`--no-brotli`, `--fast4g` para rede lenta), o tempo e a memória com a partitura aberta; `--play` mede depois de Tocar; `--breakdown`, para onde vai a memória. A memória de um usuário é a do `measure-release.mjs` (L5w).
- **Conferir o que toca, sem som**: `node tools/leve/check-playback.mjs` (as notas enviadas ao motor de áudio contra o MIDI do app real, e os perfis de articulação contra os arquivos); `check-sound.mjs`: o som da fonte cortada por instrumento contra a inteira, amostra por amostra. Com `#log` no fim do endereço, os registros dos dois motores vão para o console.
- **Testes**: `npm test` (lógica) e `npm run test:e2e` (navegador). Só a versão leve: `npm run test:leve` (`tests/e2e/leve*.spec.ts`, que servem `dist-leve/` sozinhos). Antes de publicar: regra 7. No Docker: `npm run test:linux` (uns 50 min).
- **Rede bloqueada**: se um download for recusado, não contorne: procure o mesmo num registro de pacotes (apt, npm, PyPI) ou num repositório público do MuseScore, como `setup.sh` faz. Senão, BLOQUEADO.

## Relatório dos agentes

Todo agente termina com este bloco, e só ele:

```
STATUS: PRONTO | BLOQUEADO | PRECISA_DO_USUARIO
ITEM: <nome do item>
FEITO: <2 a 4 linhas>
COMPARADO: <o que foi comparado com o protótipo ou com resultados gravados, e o que não foi>
MEDIDO: <tamanho baixado e memória, se o item mexe nisso; senão "não se aplica">
COMMIT: <hash curto, ou "nenhum">
BUSCA: <o que foi conferido na busca e o que mudou nela (regra 11), ou "sem impacto" e por quê>
DECISÕES: <as decisões tomadas sozinho, ou "nenhuma">
PROBLEMA: <só se BLOQUEADO ou PRECISA_DO_USUARIO: o que travou, as opções e a recomendação>
```

## Fila

Item grande demais: o agente faz a primeira parte e divide o resto em itens novos logo abaixo.

**Feitos:** em `docs/LEVE-REGISTRO.md`.

*No ar desde 2026-12-08: https://app.melodraft.com (L8; também https://notavia.pages.dev). O repositório é público. Publicar: regra 7 e `docs/PUBLICAR.md`.*

### Depois do lançamento

Seguem no escopo; uma diferença que sobra vira item novo aqui. O detalhe: registro, "Depois do lançamento: o detalhe dos itens" e L9g2.

*L23. Converter arquivo para partitura: prioridade do usuário (2026-12-20). Detalhe: registro, "Análise: Converter arquivo" e "Pedido do usuário: as melhorias do Converter arquivo".*

- [ ] **L55. Os acordes tocam sempre como piano [Opus, high]**: trocar o instrumento (Layout) não muda o som das cifras. Refazer o caso; conferir pelo áudio se o "Timbre" do Mixer muda; e deixar escolher o som dos acordes onde se procura, ouvido na hora e salvo (registro, "Pedidos de 2026-12-29").
- [ ] **L54. O servidor do Converter que reiniciou sozinho [Opus, high]**: duas vezes em 2026-12-29, e duas conversões se perderam; achar a causa, só lendo (registro, L53c).
- [ ] **L57. No Desenhar, ir para os lados sem dar zoom, no tablet e no celular [Opus, high]**: hoje os dois dedos movem e dão zoom no mesmo gesto. Dois dedos que andam juntos só movem, e para o lado, reto; o zoom só com a pinça clara; e um jeito de travar o zoom. Com a impeccable (registro, idem).
- [ ] **L58. Um espaço nas letras sem ir à próxima nota [Opus]**: no MuseScore é Ctrl+Espaço (Alt no Mac), e Shift+Espaço volta à sílaba anterior. Provar que o Ctrl+Espaço funciona aqui, dizê-lo onde se escreve a letra, e um botão no tablet e no celular (registro, "Pedidos de 2026-12-29").
- [ ] **L56. Auditoria do Desenhar [Opus, high]**: com a impeccable (audit e critique), em computador, tablet e celular, com caneta, dedo e mouse; a lista por gravidade, e cada problema corrigido ou como item (registro, idem).
- [ ] **L46. As novidades de cada versão [Opus, high]**: um popup na 1ª vez em cada versão, o histórico em Ajuda > Novidades e o número da barra (registro, L46).
- [ ] **L23y. A letra da música na foto e no PDF [Opus, xhigh, ultracode]**: o homr só lê as notas; cada sílaba na nota certa.
- [ ] **L52. Digitalizações de verdade para medir o Converter [Opus]**: umas 20 do IMSLP, com o gabarito do OpenScore, baixadas uma a uma pelo Chrome (registro, L52).
- [ ] **L51c. As ligaduras que o app perde ao abrir [Opus, high]**: no concerto grosso, 629 das 1323 que o homr leu (registro, L51).
- [ ] **L23k8. A barra da voz [Opus, xhigh]**: segue a do L34 (registro, L23k5). Falta música nova com o compasso certo.
- [ ] **L23k6b. O que ainda piora nos outros instrumentos [Opus, xhigh]**: voz com piano (`p6_lied`), `Reunion`, `r_nova_banda` e as músicas em que as figuras se perdem (registro, L23k6). Pede música nova.
- [ ] **L23k7b. A batida do piano tocado por gente [Opus, xhigh]**: a barra ainda erra em 29 de 47; nas peças lentas, a batida sai na metade ou no dobro (registro, L23k7). Pede música nova.
- [ ] **L41c. Quando o áudio fica só com o MT3 [Opus, xhigh]**: as duas portas do L41 parecem largas demais; o caso `Dawn`; e o tempo que falta, que pula no 1º trecho (registro, L41 e L40c).
- [ ] **L48c. A busca com frases de músicos de verdade [Opus]**: medir com `tools/leve/busca/mede.mjs`, e o tempo num celular de verdade (registro, L48).
- [ ] **L43b. Dizer o que houve quando não sai partitura [Opus]**: a pergunta do "Ruim", também na falha e no arquivo recusado (registro, L43).
- [ ] **L23w2. A pauta apagada como repetida [Opus, high]**: o homr às vezes tira uma pauta boa: sobram 14% das notas (registro, L23w).
- [ ] **L32c. As pautas escondidas que ainda erram [Opus, high]**: sem nome e de mesma clave, vão para a de cima; e a foto com os sistemas colados (registro, L32b).
- [ ] **L44c. As pautas de um sistema que ainda não batem [Opus, high]**: uma barra que o homr perdeu ou inventou; 8 de 554 sistemas (registro, L44); e um hinário de órgão (R29).
- [ ] **L44d. As pausas de vários compassos que ainda escapam [Opus, high]**: 3 de 87 arquivos (registro, L44b); a letra de jazz (5 de 6); conferir pelo número no começo da linha (R29).
- [ ] **L59. O PDF com a grade e as partes [Opus, high]**: sai tudo em fila, 44 compassos viram 1090, e tocar trava (registro, "Relatos de 2026-12-29", o R29).
- [ ] **L60. Duas páginas lado a lado na mesma folha [Opus, high]**: perde metade da música, 68 de 125 compassos (R29).
- [ ] **L61. A tablatura embaixo da pauta [Opus, high]**: vira pautas inventadas, e claves e partes se trocam (R29).
- [ ] **L62. As quiálteras que saem erradas [Opus, high]**: um relato sem arquivo; medir com páginas nossas (R29).
- [ ] **L42d. Os números de exercício que ainda escapam [Opus, high]**: os de 3 dígitos em letra grande e inclinada (uma página de 28), "Nº 3", letras e a página com um só (registro, L42c).
- [ ] **L49b. A conta quando o compasso é partido [Opus]**: o que uma barra de repetição corta em dois, e a anacruse no meio da peça, contam cada um (registro, L49).
- [ ] **L35c. O resto dos textos e da digitação [Opus, high]**: p, i, m, a, cordas em círculo e pestana; dedos que faltam na foto; textos fora do vocabulário; D.C., Fine e Coda que toquem (registro, L35b).
- [ ] **L50b. O que sobrou do concerto [Opus, high]**: 3 ligaduras; no baixo de duas vozes, 5 de valor e um uníssono; o subtítulo ao lado do andamento (registro, L50).
- [ ] **L51b. O que sobrou do concerto grosso [Opus, high]**: a clave errada no meio da linha (8 trechos), a linha de 8ª, a armadura falsa, os garfos e os números de ensaio (registro, L51).
- [ ] **L23o4. O que ainda faz uma foto sair muito errada [Opus, xhigh, ultracode]**: a tremida, a sem claves, a torta de 7 a 12 graus, a escrita à mão (R29) e o aviso, que pega 24 das 63 ruins (registro, L23o3 e L36).
- [ ] **L23o7. A barra final lida como repetição, de longe [Opus, high]**: 3 de 10 pautas da foto das escalas; e a foto que corta o fim da pauta perde a última nota sem dizer (registro, L23o6 e L31).
- [ ] **L23m4. O título em duas linhas [Sonnet]**: só a primeira sai (registro, L23m2).
- [ ] **L23x2. Os nomes que faltam [Opus]**: "B♭ Trumpet" e um nome só para duas pautas (registro, L23x).
- [ ] **L23n2. A marca do compasso no original [Opus, high]**: 18 das 26 divisões do piano longe da barra (registro, L23o).
- [ ] **L35. A dinâmica e as articulações do PDF limpo [Opus, xhigh]**: o copista ao lado do homr (dinâmica, 115 de 128 contra 76; registro, L31) ou o Audiveris, que já está no serviço.
- [ ] **L23o2. Os erros em série do homr [Opus, xhigh]**: uma clave errada ou um acorde repetido saem com confiança alta (registro, L23o); avisar. O copista aponta 51 de 54 compassos errados no PDF limpo e na tela (L31): depois do L35.
- [ ] **L45b. O instrumento que muda no MIDI, no MEI e no MNX [Opus, high]**: das 108 percussões, 71, 106 e 107 voltam com outro som (`docs/EVIDENCE.md`, "L45"). Ler melhor, sem mudar o gravado.
- [ ] **L14b. A primeira linha do painel Braille, sem o nome [Opus]**: trocar pede recompilar o motor (registro, L23o6).
- [ ] **L40h. A 2ª publicação, com tudo [Opus]**: como no L40g, com a janela das novidades (L46; registro, L40g).
- [ ] **L53b. O Desenhar com caneta de verdade (com o usuário)**: em compassos inteiros, no iPad e num tablet Android, e medir de novo (`docs/CANETA.md`; registro, L53).
- [ ] **L48b. A busca lida por quem fala cada língua (com o usuário)**: espanhol, francês, alemão, japonês e chinês estão prontos, mas os textos são de IA; o espanhol do app mistura tú e usted (registro, L48 e L53c).
- [ ] **L29b. A troca de versão no iPhone (com o usuário) [Sonnet]**: visto no site, no Chromium e no WebKit: o aviso (L39d) e a recuperação sozinha (L40c). Falta o iPhone.
- [ ] **T1. As Paletas também em lista, com ícone e nome (com o usuário: só quando ele pedir) [Opus]**: **só no branch `teste/ideias`, nunca no `main`**, para um usuário testar (registro, "T1 e T2").
- [ ] **T2. Selecionar notas e letras com um botão no início e no fim (com o usuário: só quando ele pedir) [Opus, high]**: para copiar, recortar e mover; mesmo branch e mesma regra do T1.

*Adiados pelo usuário em 2026-12-15: 25 itens, parados até ele pedir. Estão em `docs/LEVE-REGISTRO.md`, "A fila adiada"; um item que não seja do Converter entra lá, e um teste que falha às vezes, no L7q de lá.*

## Decisões tomadas

- 2026-12-10 (usuário): o nome MuseScore não aparece no app, fora a frase de que ele foi feito em cima do MuseScore (L14). Vale para todo texto novo. Desde 2026-12-11, saem também as telas que só falam dele (Sobre, partes da Ajuda e do Aprender): não construí-las; a lista, com o usuário.

As decisões de cada item estão em `docs/LEVE-REGISTRO.md`, e as antigas do usuário, lá, em "Decisões do usuário movidas de `docs/LEVE.md`". Elas valem: antes de mudar o que um item anterior fez, procure lá (Grep pelo assunto).
- 2026-12-23 (usuário): o acerto do Converter tem de ser o maior possível. Cada item que mexe na leitura mede antes e depois nos conjuntos que já existem, e não entra se piorar algum. O esforço é o da marca. **Ultracode**: até 4 agentes juntos num item. Depois do L40h, o orquestrador para.
- Do usuário (inteiras: registro, L53c): o "Ruim" não treina nenhuma IA; relato todo no ar, apagar os arquivos dele e as cópias; "não entra se piorar algum" só tem três exceções (L41, L23k6, L23k7).
- 2026-12-26 (usuário): publicar não precisa mais do ok dele; nas escolhas, seguir a recomendação. Os casos da regra 3 continuam valendo.
- 2026-12-27 (usuário): só duas publicações até o fim da fila, o L40g (feita em 2026-12-29) e o L40h; fora delas, só por defeito grave no site. Um item do meio não publica: escreve no registro o que a publicação precisa.
- 2026-12-29 (usuário): fazer todos os itens, vários ao mesmo tempo. Aqui, um comando pesado por vez (15 GB), e cada agente só nos arquivos do seu item; os do app podem ir para a nuvem.
- 2026-12-29 (usuário): antes de publicar, os testes rodam no GitHub; o `test:linux` é reserva (regra 7).

## Onde estamos

O que existe hoje; o histórico e as medidas, no registro.

- **O motor** (`tools/leve/engine/`, 2,03 MB com Brotli; cada importador, exportador, o de tocar e o de editar numa parte baixada só quando usada) abre os arquivos do MuseScore (também das versões 1 e 2 e a pasta `.mscx`), MusicXML, Guitar Pro e Power Tab, MEI, TablEdit, MIDI, Band-in-a-Box, MuseData, Bagpipe Music Writer, Capella, Overture e MNX, e devolve os comandos de desenho. Grava `.mscz`, a pasta `.mscx`, MusicXML, MIDI, MEI, MNX, LRC, Braille, PDF, PNG, SVG, WAV, MP3, OGG, FLAC, AAC e o vídeo MP4. Toca pelo motor de áudio do protótipo, com o mixer, e o que se escreve toca na hora (L9j). Edita as partes (L7a) e as notas, pelo painel Braille (L3f2) e pelas ações do MuseScore (`leve_action`, L9a, L9d a L9h), com Desfazer e Refazer (L7c). Guarda abertas as partituras das abas (até 4 e 128 MB; L7e a L7p).
- **O app** (`leve/`) tem a casca da direção B: início com recentes e o apoio, por Pix em português ou pelo Ko-fi nos outros idiomas; Arquivo > Novo, também de modelo; Abrir, Salvar, Salvar como, uma cópia, a seleção, Exportar, Imprimir, Propriedades do projeto e Sair; a busca "O que você quer fazer no Melodraft?", com uma IA pequena no aparelho, nos sete idiomas (L48); Desenhar, Beta: a caneta, o dedo ou o mouse na pauta viram nota, também compasso a compasso, com uma borracha (L53, L53c); Converter arquivo, pelo serviço em `convert.melodraft.com` (`docs/CONVERSOR.md`) ou, no Chrome e no Edge do computador, quando a fila demora ou o serviço recusa, pelo homr no navegador (L23a4): fotos, também várias do celular, PDF, inteiro ou só as páginas escolhidas, áudio de piano, de voz solo ou de outros instrumentos, com o ritmo e o compasso dele, e o som de uma aba; abre numa aba nova, com o original ao lado (L23n), um anel nas notas menos certas (L23o), "Numerar todos os compassos" (L49), a faixa dos compassos que não fecham a conta (L42b), a do mesmo sinal em quase toda nota (L50c) e o "Ruim" por escrito (L23g, L30), e a tira acompanha de janela fechada (L27b); o que ele arruma na foto e no PDF: registro, "O Converter em 2026-12-27" e L40g; Adicionar > Compassos, Quadros, Linhas, Texto, cifras, baixo cifrado e letras, com o modo de editar texto, a barra de texto e os Caracteres especiais; os popups da partitura; as Paletas, a Paleta principal e as ações das células; Propriedades (F8); Formatar > Estilo e o resto do Formatar; Ferramentas; Visualizar, as visões e o zoom, Configuração de reprodução e Áreas de trabalho, com o seletor da barra de status; Navegador e Linha do tempo; o guia; os oito menus (216 itens; 150 funcionam); os plugins de fábrica e os do usuário (de arquivo, pasta ou `.mext`), com as janelas feitas do QML; Editar > Preferências (as 15 páginas: salvamento automático, temas e aparência); as partes em abas; tocar, com o Mixer inteiro; a seleção; a entrada de notas por barra, teclas, clique, toque, MIDI e Teclado de piano, com tablatura, Percussão e as alças; Editar, Encontrar, Histórico, Filtro de seleção e o menu de contexto; Braille; Layout e Instrumentos; sete idiomas; computador, tablet e celular; instalável como app; em `app.melodraft.com`, o Google Analytics só depois do Aceitar, com os eventos anônimos do app; no serviço, só totais por dia (`totais.mjs`), com as recusas que o app decide sozinho à parte.
- **Peso, com `triumph.mscz`:** a página baixa 3,77 MB com Brotli, mostra a página 1 em 0,7 s e usa de 154 a 183 MB; tocar baixa mais 10,5 MB e leva a uns 320 MB, que voltam a uns 140 MB um minuto depois.
- **Versão nova no ar, ou rede que falha (L29):** a página que abre sem um arquivo tenta de novo por 3 minutos, e quem já estava com o app aberto é avisado para recarregar. Um download novo no código usa `fetchAgain.ts`; um `import()` da página já tenta de novo sozinho (`pieces.ts`).
