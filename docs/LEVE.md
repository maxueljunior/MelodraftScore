# Plano: a versão leve do Notavia

Pedido do usuário em 2026-11-15. O protótipo (o MuseScore Studio inteiro em WebAssembly, com o Qt) continua existindo para quem precisa dele, mas é pesado: demora para abrir, usa memória demais em tablet e celular, a interface dele não dá para redesenhar, e cada mudança custa um build longo. A versão leve tem de ter **as mesmas funções do protótipo**, com outra construção.

**Roda sozinho com `/leve`**: um agente novo por item da "Fila", com o Fable 5.2. Este arquivo é o único que o orquestrador e os agentes precisam ler inteiro. `docs/PARIDADE.md` (400 KB) e `docs/EVIDENCE.md` (725 KB) são do protótipo: procure neles só o trecho de que precisar, nunca leia inteiros.

## Como ela é feita

Três peças:

1. **O motor**: o código de notação do próprio MuseScore Studio 4.7.6 (`src/engraving`), compilado para WebAssembly **sem o Qt**. Ele abre o arquivo, calcula a página e as edições, e devolve o que desenhar. Fica em `tools/leve/engine/`. Por isso a gravura e os arquivos `.mscz` são os mesmos do protótipo, sem reescrever a lógica musical.
2. **A página**: a interface inteira em TypeScript e HTML, desenhada com a skill impeccable. Ela desenha a partitura num canvas a partir dos comandos do motor (`leve/src/draw.ts`). O app fica em `leve/` (Vite próprio); o motor roda num worker (`leve/src/engine.worker.ts`).
3. **O som**: o motor de áudio que o protótipo já usa (`MuseAudio.js`, separado do app), reaproveitado.

O código antigo com Verovio (`src/`) fica guardado como está. Nada é apagado (decisão de 2026-11-05). A versão leve não usa o Verovio: com ele o desenho nunca seria igual e cada função teria de ser reescrita à mão.

## Regras

1. **Mesmas funções, desenho próprio** (decisão do usuário em 2026-11-15). Os menus, os nomes e os atalhos são os do MuseScore Studio. A aparência é do Notavia, feita com a impeccable, pensada desde o começo para computador, tablet e celular. Não copiar a tela do Qt.
2. **"Igual" se prova comparando.** A música tem de sair igual à do protótipo: mesmas posições na página, mesmo arquivo salvo, mesmo resultado de cada ação. Compare com o protótipo (`npm run dev:wasm`, quando houver o build) ou com resultados gravados em `tests/fixtures/`. Diga no relatório o que foi comparado e o que só seguiu o código-fonte.
3. **Decidir sem perguntar.** Numa escolha técnica ou de desenho, siga o código do MuseScore, a recomendação da impeccable e os padrões já usados aqui, escreva a decisão na seção do item em `docs/LEVE-REGISTRO.md` e siga. Só devolva **PRECISA_DO_USUARIO** para: conta, senha ou pagamento; apagar trabalho já feito; tirar uma função do escopo; ou uma escolha de produto que mude o que o usuário vai ver de forma que ele não pediu.
4. **Skill impeccable** (`.claude/skills/impeccable/SKILL.md`) em todo trabalho de interface. É tela de uso (modo Operate): clareza, padrões conhecidos, teclado e toque. Antes de editar interface, ler `reference/craft-floor.md`. Conferir pelo resultado desenhado, em 1600×1000 (computador), 820×1180 (tablet) e 390×844 (celular).
5. **Leve é requisito, e se mede.** Todo item que muda o que a página baixa ou guarda na memória registra na seção do item em `docs/LEVE-REGISTRO.md`: o tamanho baixado (comprimido) e a memória com `tests/fixtures/canvas/triumph.mscz` aberta. O que não é preciso para a primeira tela é baixado depois (por exemplo, as fontes de música que a partitura não usa).
6. **Mudanças no código do MuseScore são patches** em `tools/leve/engine/patches/` (aplicados por `tools/leve/setup.sh`), pequenos e com o motivo. O código novo do motor fica em `tools/leve/engine/`. Tudo é GPL-3.0, como o resto.
7. **Um item por agente, um commit por item**, com os testes passando, só dos caminhos do item. Na nuvem, push do branch da sessão depois do commit (a máquina é apagada no fim). No computador do usuário, sem push. Não mexer em `landing/`, em `tools/engine-probe/` nem em `main`.
8. **Orçamento por item** (decisão do usuário em 2026-11-15: gastar o mínimo sem perder qualidade). Um item fecha quando o critério de "pronto" dele é atendido, não quando tudo ficou perfeito. O que sobrar vira item novo na fila, com os números medidos, e o agente segue. Três tentativas sem avanço no mesmo problema: parar, BLOQUEADO, com o que foi tentado. Não ler arquivos grandes inteiros, não recompilar sem motivo (cada build do motor custa minutos), e não refazer o que um commit anterior já fez. Igualar um detalhe ao MuseScore além do que o item pede não é do item.
9. **Qual modelo faz o quê** (decisão do usuário em 2026-11-15). Cada item da fila traz **[Opus]** ou **[Fable]**. **[Opus]** (Opus 5.5, esforço high) é o padrão: trabalho bem especificado, que se confere por teste, medida ou captura. **[Fable]** (Fable 5.2) só para o que é crítico: onde um erro fica escondido e sai caro depois (código C++ novo do motor que decide se a música sai igual, a ligação com o motor de áudio, um desenho de base que todo o resto vai usar). Quem cria um item novo marca o modelo por esse critério; na dúvida, [Opus]. Um item [Opus] que voltar BLOQUEADO duas vezes sobe para [Fable] uma vez.
10. **Escrever pouco e simples, e no lugar certo.** Este arquivo é lido inteiro por todo agente, então tem de continuar curto (menos de 25 KB). Ao terminar um item: tire o item da "Fila" e acrescente o nome dele a "Feitos"; em `docs/LEVE-REGISTRO.md` acrescente no fim uma seção do item com o que ficou pronto (duas ou três linhas), as medidas e as decisões tomadas; e em "Onde estamos" só corrija a linha que deixou de ser verdade. Itens novos entram na "Fila" em duas ou três linhas. Medidas e comparações longas vão em `docs/EVIDENCE.md`, seção "9. The light version", em inglês como o resto. Tudo em português simples.

## Como preparar e testar

- **Preparar** (uma vez por máquina ou sessão nova, cerca de 30 minutos): `bash tools/leve/setup.sh`. Baixa o compilador (Emscripten 4.0.7), o código do MuseScore 4.7.6, o HarfBuzz e a zlib para `.cache/leve/` (fora do Git), monta a pasta de dados e compila o motor. Rodar de novo é seguro e rápido.
- **Recompilar o motor** depois de mudar `tools/leve/engine/`: `bash tools/leve/setup.sh` de novo (só recompila o que mudou).
- **Ver uma partitura desenhada**: `node tools/leve/render.mjs <arquivo.mscz> <pasta de saída> --png [--pages N]`. Grava os comandos de desenho de cada página (`page-N.json`), uma imagem (`page-N.png`) e uma linha com páginas, tempos e memória.
- **A página (app leve)**: `npm run dev:leve` abre em http://localhost:5174 (o motor e os dados vêm direto de `.cache/leve/`). `npm run build:leve` gera `dist-leve/` (o app, o motor em `engine/` e os dados em `res/` com `res/manifest.json`), que funciona em qualquer servidor estático; `npm run preview:leve` serve essa pasta com Brotli em http://127.0.0.1:4174.
- **Menus do app**: `node tools/leve/menus.mjs` escreve `leve/src/menuData.ts` e `leve/src/actionData.ts` a partir do código do MuseScore em `.cache/leve/ms/` (menus, títulos, atalhos e a tradução em português); `--check` só confere se estão em dia.
- **Medir a página**: `node tools/leve/measure-app.mjs [partitura.mscz ...]` (depois do `build:leve`): o que a página baixa com Brotli (`--no-brotli` para sem compressão, `--fast4g` para rede lenta), o tempo e a memória com a partitura aberta. A primeira vez é lenta (comprime tudo e guarda em `.cache/leve/br/`).
- **Testes**: `npm test` (lógica) e `npm run test:e2e` (navegador). Só o teste da versão leve: `npm run test:leve` (`tests/e2e/leve.spec.ts`, que serve `dist-leve/` sozinho). Dois testes de `npm test` falham desde antes e são do protótipo (`addInstrument`, `narrowScreen`): não são da versão leve.
- **Rede bloqueada**: se um download for recusado, não contorne. Procure a mesma coisa num registro de pacotes (apt, npm, PyPI) ou num repositório público do MuseScore, como `setup.sh` faz com a zlib e o HarfBuzz. Se não houver, BLOQUEADO.

## Relatório dos agentes

Todo agente termina com este bloco, e só ele:

```
STATUS: PRONTO | BLOQUEADO | PRECISA_DO_USUARIO
ITEM: <nome do item>
FEITO: <2 a 4 linhas>
COMPARADO: <o que foi comparado com o protótipo ou com resultados gravados, e o que não foi>
MEDIDO: <tamanho baixado e memória, se o item mexe nisso; senão "não se aplica">
COMMIT: <hash curto, ou "nenhum">
DECISÕES: <as decisões tomadas sozinho, ou "nenhuma">
PROBLEMA: <só se BLOQUEADO ou PRECISA_DO_USUARIO: o que travou, as opções e a recomendação>
```

## Fila

A primeira entrega, escolhida pelo usuário em 2026-11-15, é **abrir, ver, tocar e exportar**. Depois vêm escrever notas e o resto das funções do protótipo. Cada item é um agente. Se um item se mostrar grande demais para uma sessão, o agente faz a primeira parte, divide o resto em itens novos logo abaixo e marca só o que fez.

**Feitos:** L0, L1, L2, L3a, L3b, L4, L2b, L6a, L2a. O que cada um entregou está em `docs/LEVE-REGISTRO.md`.

*Ordem (revista em 2026-11-16): primeiro o que falta da primeira entrega (exportar, baixar menos, tocar, partes), depois o que ficou dos formatos, os acabamentos, e por fim o fechamento com o usuário.*

- [ ] **L5. Tocar. [Fable]** Reaproveitar o motor de áudio do protótipo (`MuseAudio.js`) e a fonte de som, com tocar, parar, cursor e andamento. Ver primeiro como o protótipo liga as duas peças (`docs/EVIDENCE.md`, procurar "MuseAudio").
- [ ] **L6b. Exportar a página desenhada e imprimir [Fable]**: PDF, PNG e SVG a partir dos comandos de desenho, com o texto e as fontes certos, e imprimir. É desenho de base (o Qt fazia isso; aqui não há Qt): decidir como o PDF é escrito, com as fontes embutidas.
- [ ] **L6c. Exportar áudio [Opus]** (WAV, MP3, OGG, FLAC), depois do L5, reaproveitando o que o protótipo usa.
- [ ] **L6d. Exportar Braille, MEI, MNX e LRC [Opus]**, que estão no diálogo Exportar, desligados. O escritor de MEI fica no módulo que o motor não compila (precisa do `notation`, com Qt); ver os de Braille (`src/braille`), MNX (o mesmo `mnxdom` do L4c) e LRC. Comparar com arquivos exportados pelo app real, se houver em `tests/fixtures/`.
- [ ] **L6e. Abrir uma pasta `.mscx` no app [Opus]**: o app já grava a pasta (Salvar como, no Chrome e no Edge) e o motor a reabre, mas Abrir lê só o arquivo `.mscx`, sem o estilo e as partes da pasta. Pedir a pasta ao navegador como o protótipo faz (item 2g de `docs/PARIDADE.md`). E uma partitura importada, salva, não leva `audiosettings.json` (o app real o faz dos instrumentos): ver se pesa ao reabrir no MuseScore.
- [ ] **L7. Partes [Opus]**: abrir e ver cada parte da partitura.
- [ ] **L4f. As diferenças contra as referências de teste do MuseScore. [Opus]** No L4, os arquivos de teste do próprio MuseScore abriram todos, mas nem todos deram o mesmo resultado que a referência do teste: MusicXML 32 iguais e 23 só com números diferentes em 88; Guitar Pro 185 e 30 em 234; MEI 54 e 10 em 64; TablEdit 44 e 2 em 46. Descobrir o porquê, por classes de causa (o teste do MuseScore roda com outras configurações? falta um passo no motor? é diferença de texto?), com um exemplo de cada. Consertar o que for erro do motor e couber; o resto vira item. Pronto quando cada diferença que não é só de número tem uma causa escrita.
- [ ] **L4a. Abrir MIDI [Opus]** (`.mid`, `.midi`, `.kar`). O importador usa o Qt 274 vezes em 35 arquivos (`QList` 101, `QString` 86, `QXmlStreamReader`, e `QTextCodec` para a letra), fora a tabela do diálogo (141): trocar pelos tipos do `muse::` num patch, sem mudar a lógica, e conferir com as 96 referências de `src/importexport/midi/tests/midiimport_data` (molde: a varredura do L4 em `docs/EVIDENCE.md`). Opções nos padrões do app (nota mais curta 1/16, andamento arredondado, repetições expandidas).
- [ ] **L4e. As opções de importação [Opus]**: a tela de Preferências > Importar do MuseScore (MusicXML: layout, quebras, fonte padrão, inferir tipo de texto; MEI: layout; MIDI e Overture quando abrirem) e o diálogo de importação de MIDI. Hoje valem os padrões do app real, escritos em `levemusicxmlconfiguration.h` e `leveimportconfiguration.h`.
- [ ] **L3e. Achados da auditoria do L3b. [Opus]** (1) Atalhos que o navegador toma para si: Ctrl+W fecha a aba do navegador, não a partitura; Ctrl+N, Ctrl+Tab e Alt+letra (abrir menu pela letra) também não chegam à página no Chrome; ver o que o MuseScore faria e o que dá (ex.: app instalado como PWA, que recebe Ctrl+W) e dizer isso na Ajuda. (2) No celular os submenus abrem por cima do menu, deslocados 24 px; trocar por "entrar e voltar" (um item "Voltar" no alto). (3) `prefers-reduced-motion` desliga tudo de uma vez (`0.01ms`); deixar as mudanças de cor e tirar só o deslocamento do aviso. (4) Item de menu desligado com foco fica cinza; pensar num foco que não pareça um item ativo. (5) A Ajuda > Manual online abre o manual do MuseScore; conferir se o PRODUCT.md quer isso ou um manual do Notavia.
- [ ] **L3c. Memória da casca. [Opus]** Com `triumph` aberta, a página usa 182 MB (176 depois da coleta de lixo); antes da casca eram 162 MB, com as mesmas 2 páginas desenhadas. Achar de onde vêm os 20 MB (camadas compostas das sombras e da mesa, a fonte Archivo, o DOM das barras) com o DevTools (`Memory`, `Layers`) e reduzir sem mudar a aparência. Medir com `measure-app.mjs`.
- [ ] **L4b. Abrir os outros importadores com Qt [Opus]**, um por vez, do menor para o maior: Band-in-a-Box (26 usos do Qt), MuseData (49), Bagpipe Music Writer (156, muitas `QRegularExpression`), Capella (195, com `QFont` e `QColor`), Overture (354, com `QTextCodec` para GBK). Mesmo caminho do L4a; cada um com o tamanho do motor antes e depois.
- [ ] **L4c. Abrir MNX [Opus]** (`.mnx`, `.json`). Sem Qt, mas o CMake do módulo baixa o `mnxdom` do GitHub e ele avisa erros com exceções do C++, e o motor é compilado sem elas: ver o custo de ligar as exceções (`-fwasm-exceptions`) só nesse módulo, ou de baixá-lo à parte.
- [ ] **L4d. Importadores baixados à parte [Fable]**: os quatro do L4 somam 324 KB ao motor com Brotli (1,82 para 2,14 MB) e vão aumentar com o L4a e o L4b. Decidir como carregar cada importador só quando um arquivo dele é aberto (módulos WebAssembly separados, ou um segundo motor), sem mudar a partitura que sai.
- [ ] **L2e. A FreeSans e a Bravura que toda partitura baixa. [Fable]** 663 KB com Brotli de `FreeSans.ttf` só servem às métricas de tablatura que todo `StaffType` calcula ao ser criado (`setFretMetrics`, também numa pauta normal); a Leland (e com ela a Bravura, 382 KB, reserva) é carregada pelo construtor de todo `Score`. Calcular essas métricas só quando uma tablatura as usa, num patch, sem mudar a música (comparar com o L2a: `render.mjs` antes e depois, e as 164 partituras). Ver `docs/EVIDENCE.md`, seção 9, L2a.
- [ ] **L2f. Fontes de texto menores. [Fable]** A `FreeSerif.ttf` é 1,42 MB dos 2,13 MB de `triumph` com Brotli (3,3 MB sem compressão). Ver se um subconjunto (só as letras e tabelas que a partitura usa, ou só as escritas latinas, com a fonte inteira baixada depois) mede igual no FreeType e no HarfBuzz; se não der para provar que mede igual, não fazer.
- [ ] **L4g. Abrir `demos/Reunion.mscz`. [Opus]** Não abre (antes e depois do L2a): `ImageStore::add` chama uma função que não existe no motor (a partitura tem uma imagem em `Pictures/`). Ver o que falta registrar para as imagens e se o desenho delas chega à página.
- [ ] **L2d. Letra que a fonte de texto não tem. [Fable]** Um caractere comum (não de uso privado, por exemplo chinês) que a fonte do texto não tem: o protótipo usa a DejaVu Sans (a reserva do Qt para WebAssembly), o motor mede o `.notdef` da fonte e o navegador desenha com uma fonte do sistema; a largura e o desenho saem diferentes. Fazer o motor e a página usarem a mesma fonte de reserva do protótipo. Visto pelo código e por um teste no canvas, ainda não numa partitura (`docs/EVIDENCE.md`, seção 9, L2b).
- [ ] **L3d. Os outros idiomas do app. [Opus]** Hoje só inglês e português (`leve/src/i18n.ts`, e `en`/`pt` em `menuData.ts` e `actionData.ts`). Pôr os idiomas da landing (espanhol, francês, alemão, japonês, chinês simplificado): os títulos do MuseScore saem dos `.ts` de `.cache/leve/ms/share/locale/` (estender `tools/leve/menus.mjs`), e cada idioma vira um arquivo baixado só por quem o usa; as mensagens próprias do Notavia são traduzidas à mão. Japonês e chinês seguem a regra de `DESIGN.md` (sem espaçamento nas letras).
- [ ] **L2c. Zoom de 800% e 1600%. [Opus]** O MuseScore tem esses passos; a página vai até 400%, porque cada página é um canvas inteiro (no máximo 16 milhões de pixels, 64 MB). Para ir além, desenhar só o pedaço da página que está à vista.
- [ ] **L8. Fechar a primeira entrega (com o usuário):** mostrar ao usuário o que abre, toca e exporta, com as medidas, e perguntar a ordem da próxima fatia (escrever notas, paletas, inspetor e o resto).

## Decisões tomadas

- 2026-11-15 (usuário): a versão leve tem de ter as mesmas funções do protótipo; mesmas funções com desenho próprio; primeira entrega é abrir, ver, tocar e exportar; o que pesa no protótipo são as quatro coisas (demora para abrir, memória, interface difícil de ajustar, caro de desenvolver); o trabalho roda sozinho com o Fable 5.2, e o usuário só é chamado quando a decisão for dele.
- 2026-11-15 (usuário): os itens críticos com o Fable 5.2, os outros com o Opus 5.5 no esforço high (regra 9), porque o Fable custa caro; economizar sem perder qualidade (regra 8). Isto troca o "tudo com o Fable" da linha acima.
- 2026-11-15 (L2, desenho de base, decidido antes do item para ele poder ser [Opus]): (1) o motor roda num **worker**; a página fala com ele por mensagens com um número de pedido e uma resposta, como `src/engine/protocol.ts` já faz com o Verovio. (2) Mensagens da primeira versão: `init` (devolve pronto), `open` (bytes e nome do arquivo; devolve número de páginas, tamanho de cada página e a lista de arquivos de fonte que a partitura usa), `page` (número; devolve os comandos de desenho) e `close`. (3) Os dados do motor (`res/`) ficam no site como arquivos soltos, com um `manifest.json` (caminho e tamanho); o worker baixa só o que falta antes do `init` (as tabelas e as fontes padrão) e o resto quando o motor pedir um arquivo que não está lá. Se o motor não puder esperar um download no meio da conta, o worker baixa todas as fontes de música usadas pela partitura antes do `open`, lendo os nomes do arquivo aberto; anotar qual dos dois foi feito. (4) A página desenha cada página da partitura no seu próprio canvas, só as que estão à vista, com `tools/leve/web/draw.js` (passa a ser TypeScript em `leve/src/`); zoom redesenha, não estica. (5) Nada do motor entra no pacote principal de JavaScript: o `.wasm` e os dados são baixados pelo worker, com Brotli pelo servidor.
- 2026-11-15: a versão leve não usa o Verovio; usa o motor do MuseScore sem Qt. Motivo: só assim a gravura e as funções ficam iguais sem reescrever tudo.
- 2026-11-15: as fontes são lidas pelo FreeType e pelo HarfBuzz dentro do motor (o mesmo código que o MuseScore tem em `src/framework/draw/internal/`), não pelo navegador. Motivo: a largura do texto decide onde cada coisa fica na página, e assim ela é a mesma em todo navegador.
- 2026-11-15: o motor entrega a página como comandos de desenho (o formato "draw data" do próprio MuseScore) e a página desenha num canvas. Motivo: já existe no código do MuseScore, sem Qt, e deixa a interface livre do motor.
- 2026-11-16 (usuário): a direção visual do app é a B, "Trilho", a mais próxima da arrumação do MuseScore. As outras duas (A, "Estante"; C, "Lombada") ficam guardadas em `.impeccable/mocks/leve/` só como registro.

As decisões que cada item tomou estão em `docs/LEVE-REGISTRO.md`, por item. Elas valem: antes de mudar algo que um item anterior fez, procure lá (Grep pelo assunto).

## Onde estamos

Resumo do que existe hoje. O histórico, item por item, com as medidas, está em `docs/LEVE-REGISTRO.md`.

- **O motor** (`tools/leve/engine/`, 2,21 MB com Brotli) abre os arquivos do MuseScore (`.mscz`, `.mscx`, `.mscs`, e os das versões 1 e 2), MusicXML (`.musicxml`, `.xml`, `.mxl`), Guitar Pro e Power Tab, MEI e TablEdit; calcula as páginas e devolve os comandos de desenho. Grava `.mscz`, a pasta `.mscx`, MusicXML (`.musicxml`, `.xml`, `.mxl`) e MIDI. Não toca e não edita.
- **O app** (`leve/`) tem a casca da direção B: início com recentes, partituras em abas, rolagem, zoom, os oito menus do MuseScore (218 itens, a maioria ainda desligada), trilho de painéis, barra de status, Salvar, Salvar como, Salvar uma cópia e o diálogo Exportar (no Chrome e no Edge escolhendo o lugar; nos outros, por download); inglês e português; computador, tablet e celular.
- **Igual ao MuseScore real:** o MusicXML que o motor exporta é igual ao do app 4.7.6 em 4 de 5 partituras, e na quinta 2 de 890 linhas diferem na sexta casa decimal. O MIDI de 2 partituras é igual, byte a byte, ao do app real. O desenho da tela não foi comparado elemento por elemento.
- **Peso, com `triumph.mscz`:** a página baixa 5,56 MB com Brotli, mostra a página 1 em 0,8 s, e usa cerca de 193 MB no processo da página (28 MB no motor). Com `goldberg` (119 páginas), cerca de 260 MB. O protótipo baixa 21,7 MB só de motor e usa de 390 a 560 MB.
- **Rede lenta (Fast 4G do Chrome):** motor pronto em 5,0 s; `triumph` desenhada 3,3 s depois de aberta. Os arquivos da partitura são baixados juntos antes de abri-la (L2a).
- **Não medido:** cache, aparelho de verdade.
