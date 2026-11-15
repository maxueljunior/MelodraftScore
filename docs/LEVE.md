# Plano: a versão leve do Notavia

Pedido do usuário em 2026-11-15. O protótipo (o MuseScore Studio inteiro em WebAssembly, com o Qt) continua existindo para quem precisa dele, mas é pesado: demora para abrir, usa memória demais em tablet e celular, a interface dele não dá para redesenhar, e cada mudança custa um build longo. A versão leve tem de ter **as mesmas funções do protótipo**, com outra construção.

**Roda sozinho com `/leve`**: um agente novo por item da "Fila", com o Fable 5.2. Este arquivo é o único que o orquestrador e os agentes precisam ler inteiro. `docs/PARIDADE.md` (400 KB) e `docs/EVIDENCE.md` (725 KB) são do protótipo: procure neles só o trecho de que precisar, nunca leia inteiros.

## Como ela é feita

Três peças:

1. **O motor**: o código de notação do próprio MuseScore Studio 4.7.6 (`src/engraving`), compilado para WebAssembly **sem o Qt**. Ele abre o arquivo, calcula a página e as edições, e devolve o que desenhar. Fica em `tools/leve/engine/`. Por isso a gravura e os arquivos `.mscz` são os mesmos do protótipo, sem reescrever a lógica musical.
2. **A página**: a interface inteira em TypeScript e HTML, desenhada com a skill impeccable. Ela desenha a partitura num canvas a partir dos comandos do motor (`tools/leve/web/draw.js`).
3. **O som**: o motor de áudio que o protótipo já usa (`MuseAudio.js`, separado do app), reaproveitado.

O código antigo com Verovio (`src/`) fica guardado como está. Nada é apagado (decisão de 2026-11-05). A versão leve não usa o Verovio: com ele o desenho nunca seria igual e cada função teria de ser reescrita à mão.

## Regras

1. **Mesmas funções, desenho próprio** (decisão do usuário em 2026-11-15). Os menus, os nomes e os atalhos são os do MuseScore Studio. A aparência é do Notavia, feita com a impeccable, pensada desde o começo para computador, tablet e celular. Não copiar a tela do Qt.
2. **"Igual" se prova comparando.** A música tem de sair igual à do protótipo: mesmas posições na página, mesmo arquivo salvo, mesmo resultado de cada ação. Compare com o protótipo (`npm run dev:wasm`, quando houver o build) ou com resultados gravados em `tests/fixtures/`. Diga no relatório o que foi comparado e o que só seguiu o código-fonte.
3. **Decidir sem perguntar.** Numa escolha técnica ou de desenho, siga o código do MuseScore, a recomendação da impeccable e os padrões já usados aqui, escreva a decisão em "Decisões tomadas" e siga. Só devolva **PRECISA_DO_USUARIO** para: conta, senha ou pagamento; apagar trabalho já feito; tirar uma função do escopo; ou uma escolha de produto que mude o que o usuário vai ver de forma que ele não pediu.
4. **Skill impeccable** (`.claude/skills/impeccable/SKILL.md`) em todo trabalho de interface. É tela de uso (modo Operate): clareza, padrões conhecidos, teclado e toque. Antes de editar interface, ler `reference/craft-floor.md`. Conferir pelo resultado desenhado, em 1600×1000 (computador), 820×1180 (tablet) e 390×844 (celular).
5. **Leve é requisito, e se mede.** Todo item que muda o que a página baixa ou guarda na memória registra em "Estado": o tamanho baixado (comprimido) e a memória com `tests/fixtures/canvas/triumph.mscz` aberta. O que não é preciso para a primeira tela é baixado depois (por exemplo, as fontes de música que a partitura não usa).
6. **Mudanças no código do MuseScore são patches** em `tools/leve/engine/patches/` (aplicados por `tools/leve/setup.sh`), pequenos e com o motivo. O código novo do motor fica em `tools/leve/engine/`. Tudo é GPL-3.0, como o resto.
7. **Um item por agente, um commit por item**, com os testes passando, só dos caminhos do item. Na nuvem, push do branch da sessão depois do commit (a máquina é apagada no fim). No computador do usuário, sem push. Não mexer em `landing/`, em `tools/engine-probe/` nem em `main`.
8. **Escrever pouco e simples.** O que ficou pronto vai em uma linha de "Estado", em português simples. Medidas e comparações longas vão em `docs/EVIDENCE.md`, numa seção nova "9. The light version", em inglês como o resto. Este arquivo tem de continuar curto: ao passar de 40 KB, mova o que é histórico para lá.

## Como preparar e testar

- **Preparar** (uma vez por máquina ou sessão nova, cerca de 30 minutos): `bash tools/leve/setup.sh`. Baixa o compilador (Emscripten 4.0.7), o código do MuseScore 4.7.6, o HarfBuzz e a zlib para `.cache/leve/` (fora do Git), monta a pasta de dados e compila o motor. Rodar de novo é seguro e rápido.
- **Recompilar o motor** depois de mudar `tools/leve/engine/`: `bash tools/leve/setup.sh` de novo (só recompila o que mudou).
- **Ver uma partitura desenhada**: `node tools/leve/render.mjs <arquivo.mscz> <pasta de saída> --png [--pages N]`. Grava os comandos de desenho de cada página (`page-N.json`), uma imagem (`page-N.png`) e uma linha com páginas, tempos e memória.
- **Testes**: `npm test` (lógica) e `npm run test:e2e` (navegador). Dois testes de `npm test` falham desde antes e são do protótipo (`addInstrument`, `narrowScreen`): não são da versão leve.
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

- [x] **L0. O teste do motor sem Qt** (2026-11-15). O motor do MuseScore 4.7.6, sem Qt, abre um `.mscz`, calcula as páginas e devolve os comandos de desenho; a página sai desenhada num canvas com a gravura do MuseScore. As 41 partituras `.mscz` de `tests/fixtures/` abrem. Números em "Estado".
- [ ] **L1. Medir e comparar.** Inclui três pontos que o L0 deixou: (a) a largura do texto vem do FreeType com a fonte carregada num tamanho fixo e depois escalada (`fontsengine.cpp`, `LOADED_PIXEL_SIZE`), e precisa ser comparada com a do protótipo; (b) uma das fontes de `res/fonts` é recusada pelo Chromium ("cmap: Final segment start and end must be 0xFFFF"): achar qual e o que fazer; (c) uma família que o arquivo pede e não existe (em `triumph.mscz`, "FreeSerifMscore") cai em fontes diferentes no motor (Edwin) e no navegador (a serifada padrão): as duas pontas têm de escolher a mesma. O tamanho que a página baixaria (`.wasm` e dados, com Brotli), a memória e o tempo para abrir `triumph.mscz` e uma partitura grande, lado a lado com os números do protótipo (em `docs/EVIDENCE.md`, "Load time, memory and key response"). Comparar as posições na página com o protótipo ou com o app real em pelo menos três partituras; se nenhum dos dois estiver disponível na sessão, dizer isso e deixar a comparação como item novo. Resultado em "Estado".
  - *Em andamento em 2026-11-15, parado duas vezes pelo limite de uso da conta. O que já está no repositório, sem estar terminado nem conferido: o exportador de MusicXML do MuseScore ligado ao motor (`patches/0002`), `compare-musicxml.mjs` (compara o que o motor calcula com um MusicXML exportado pelo app real), `measure.mjs` (tamanho, tempo e memória, também no navegador), `web/fonts.js` (a fonte recusada pelo Chromium é a `BravuraText.otf`, consertada só na cópia da página) e `levefontprovider.cpp` (mede o texto repetindo a conta do Qt). Último achado do agente: acima de 64 pixels o Qt carrega os glifos sem hinting, e isso ainda falta aplicar. Quem retomar: conferir que compila (`bash tools/leve/setup.sh`), rodar `node tools/leve/compare-musicxml.mjs --fixtures`, e fechar o item.*
- [ ] **L2. O motor dentro de uma página.** O motor num worker, os dados baixados sob demanda (primeiro só o que a partitura aberta usa), a partitura desenhada num canvas com rolagem e zoom, uma página de cada vez conforme aparece. Pasta nova `leve/` (app Vite próprio, usando o `package.json` da raiz). Sem interface ainda além de abrir um arquivo.
- [ ] **L3. A casca do app, com a impeccable.** Uma seção da versão leve em `PRODUCT.md`, a direção visual (`shape`, depois o trabalho novo), e a tela: abrir arquivo (botão e arrastar), arquivos recentes, a partitura, zoom, páginas. Computador, tablet e celular.
- [ ] **L4. Abrir os outros formatos** que o protótipo abre (MusicXML, `.mxl`, MIDI, `.mscx`, e os demais importadores), ligando os módulos de importação do MuseScore ao motor.
- [ ] **L5. Tocar.** Reaproveitar o motor de áudio do protótipo (`MuseAudio.js`) e a fonte de som, com tocar, parar, cursor e andamento. Ver primeiro como o protótipo liga as duas peças (`docs/EVIDENCE.md`, procurar "MuseAudio").
- [ ] **L6. Exportar e imprimir**: PDF, PNG, SVG, MusicXML, MIDI, áudio e `.mscz`, e imprimir, com os mesmos resultados do protótipo.
- [ ] **L7. Partes**: abrir e ver cada parte da partitura.
- [ ] **L8. Fechar a primeira entrega (com o usuário):** mostrar ao usuário o que abre, toca e exporta, com as medidas, e perguntar a ordem da próxima fatia (escrever notas, paletas, inspetor e o resto).

## Decisões tomadas

- 2026-11-15 (usuário): a versão leve tem de ter as mesmas funções do protótipo; mesmas funções com desenho próprio; primeira entrega é abrir, ver, tocar e exportar; o que pesa no protótipo são as quatro coisas (demora para abrir, memória, interface difícil de ajustar, caro de desenvolver); o trabalho roda sozinho com o Fable 5.2, e o usuário só é chamado quando a decisão for dele.
- 2026-11-15: a versão leve não usa o Verovio; usa o motor do MuseScore sem Qt. Motivo: só assim a gravura e as funções ficam iguais sem reescrever tudo.
- 2026-11-15: as fontes são lidas pelo FreeType e pelo HarfBuzz dentro do motor (o mesmo código que o MuseScore tem em `src/framework/draw/internal/`), não pelo navegador. Motivo: a largura do texto decide onde cada coisa fica na página, e assim ela é a mesma em todo navegador.
- 2026-11-15 (L0): o motor mede o texto a 1200 pontos por polegada, como o MuseScore com o Qt (`qfontprovider.cpp`), e não a 360 como o código FreeType do MuseScore vinha; e o tamanho da fonte não é arredondado para inteiro. Patch em `tools/leve/engine/patches/`. Motivo: a 360 os textos saíam deslocados (títulos fora do centro).
- 2026-11-15 (L0): a página só carrega as fontes que a partitura aberta usa. Motivo: regra 5.
- 2026-11-15: o motor entrega a página como comandos de desenho (o formato "draw data" do próprio MuseScore) e a página desenha num canvas. Motivo: já existe no código do MuseScore, sem Qt, e deixa a interface livre do motor.

## Estado

- 2026-11-15, L0: **o motor sem Qt funciona.** Com `tests/fixtures/canvas/triumph.mscz` (3 páginas): o motor tem 8,9 MB, **1,75 MB com Brotli** (o protótipo baixa 21,7 MB só de `.wasm`); fica pronto em 0,3 a 0,4 s e abre e calcula a partitura em 0,15 a 0,2 s, no Node; usa **23 MB** de memória (o protótipo, 157 MB só no motor, e 390 a 560 MB na página). Os dados que essa partitura precisa (duas fontes de música, uma de texto e as tabelas de símbolos) somam cerca de 0,8 MB com Brotli; a pasta inteira de dados tem 19 MB e não precisa ser baixada de uma vez. As 41 partituras de teste abrem; a maior tem 4 páginas, então **falta medir uma partitura grande**. Conferido a olho numa página; **ainda não comparado posição por posição com o protótipo** (L1). O motor por enquanto só abre `.mscz` e `.mscx` e desenha: não edita, não toca e não exporta.
