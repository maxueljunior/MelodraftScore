# Plano: a versão leve do Notavia

Pedido do usuário em 2026-11-15. O protótipo (o MuseScore Studio inteiro em WebAssembly, com o Qt) continua existindo para quem precisa dele, mas é pesado: demora para abrir, usa memória demais em tablet e celular, a interface dele não dá para redesenhar, e cada mudança custa um build longo. A versão leve tem de ter **as mesmas funções do protótipo**, com outra construção.

**Roda sozinho com `/leve`**: um agente novo por item da "Fila" (modelo: regra 9). Este arquivo é o único que o orquestrador e os agentes precisam ler inteiro. `docs/PARIDADE.md` (400 KB) e `docs/EVIDENCE.md` (725 KB) são do protótipo: procure neles só o trecho de que precisar.

## Como ela é feita

Três peças:

1. **O motor**: o código de notação do próprio MuseScore Studio 4.7.6 (`src/engraving`), compilado para WebAssembly **sem o Qt**. Ele abre o arquivo, calcula a página e as edições, e devolve o que desenhar. Fica em `tools/leve/engine/`. Por isso a gravura e os arquivos `.mscz` são os mesmos do protótipo, sem reescrever a lógica musical. O código de cada importador, exportador e o de tocar fica numa parte à parte (`leve_engine.<parte>.wasm`), baixada só quando usada: `tools/leve/split-engine.mjs` divide o motor depois de cada build, e um formato novo entra na lista `PARTS` de lá.
2. **A página**: a interface inteira em TypeScript e HTML, desenhada com a skill impeccable. Ela desenha a partitura num canvas a partir dos comandos do motor (`leve/src/draw.ts`). O app fica em `leve/` (Vite próprio); o motor roda num worker (`leve/src/engine.worker.ts`).
3. **O som**: o motor de áudio que o protótipo já usa (`MuseAudio.js`, separado do app), reaproveitado com dois patches de memória (`tools/leve/engine/patches/audio/`). Roda num AudioWorklet e conversa direto com o worker do motor, com as mensagens do próprio MuseScore (`tools/leve/engine/leveplayback.cpp`, `leve/src/audio.ts`). Ele e a fonte de som só são baixados no primeiro Tocar.

O código antigo com Verovio (`src/`) fica guardado como está. Nada é apagado (decisão de 2026-11-05). A versão leve não usa o Verovio: com ele o desenho nunca seria igual e cada função teria de ser reescrita à mão.

## Regras

1. **Mesmas funções, desenho próprio** (decisão do usuário em 2026-11-15). Os menus, os nomes e os atalhos são os do MuseScore Studio. A aparência é do Notavia, feita com a impeccable, pensada desde o começo para computador, tablet e celular. Não copiar a tela do Qt.
2. **"Igual" se prova comparando.** A música tem de sair igual à do protótipo: mesmas posições na página, mesmo arquivo salvo, mesmo resultado de cada ação. Compare com o protótipo (`npm run dev:wasm`, quando houver o build) ou com resultados gravados em `tests/fixtures/`. Diga no relatório o que foi comparado e o que só seguiu o código-fonte.
3. **Decidir sem perguntar.** Numa escolha técnica ou de desenho, siga o código do MuseScore, a recomendação da impeccable e os padrões já usados aqui, escreva a decisão na seção do item em `docs/LEVE-REGISTRO.md` e siga. Só devolva **PRECISA_DO_USUARIO** para: conta, senha ou pagamento; apagar trabalho já feito; tirar uma função do escopo; ou uma escolha de produto que mude o que o usuário vai ver de forma que ele não pediu.
4. **Skill impeccable** (`.claude/skills/impeccable/SKILL.md`) em todo trabalho de interface. É tela de uso (modo Operate): clareza, padrões conhecidos, teclado e toque. Antes de editar interface, ler `reference/craft-floor.md`. Conferir pelo resultado desenhado, em 1600×1000 (computador), 820×1180 (tablet) e 390×844 (celular).
5. **Leve é requisito, e se mede.** Todo item que muda o que a página baixa ou guarda na memória registra na seção do item em `docs/LEVE-REGISTRO.md`: o tamanho baixado (comprimido) e a memória com `tests/fixtures/canvas/triumph.mscz` aberta. O que não é preciso para a primeira tela é baixado depois (por exemplo, as fontes de música que a partitura não usa).
6. **Mudanças no código do MuseScore são patches** em `tools/leve/engine/patches/` (aplicados por `tools/leve/setup.sh`), pequenos e com o motivo. O código novo do motor fica em `tools/leve/engine/`. Tudo é GPL-3.0, como o resto.
7. **Um item por agente, um commit por item**, com os testes passando, só dos caminhos do item. Na nuvem, push do branch da sessão depois do commit. No computador do usuário, sem push. Não mexer em `landing/`, em `tools/engine-probe/` nem em `main`.
8. **Orçamento por item** (decisão do usuário em 2026-11-15: gastar o mínimo sem perder qualidade). Um item fecha quando o critério de "pronto" dele é atendido, não quando tudo ficou perfeito. O que sobrar vira item novo na fila, com os números medidos, e o agente segue. Três tentativas sem avanço no mesmo problema: BLOQUEADO, com o que foi tentado. Não ler arquivos grandes inteiros, não recompilar sem motivo (cada build do motor custa minutos), e não refazer o que um commit anterior já fez. Igualar um detalhe ao MuseScore além do que o item pede não é do item.
9. **Qual modelo faz o quê** (decisão do usuário em 2026-11-15). Cada item da fila traz **[Opus]** ou **[Fable]**. **[Opus]** (Opus 5.5, esforço high) é o padrão: trabalho bem especificado, que se confere por teste, medida ou captura. **[Fable]** (Fable 5.2) só para o que é crítico: onde um erro fica escondido e sai caro depois (código C++ novo do motor que decide se a música sai igual, a ligação com o motor de áudio, um desenho de base que todo o resto vai usar). Quem cria um item marca o modelo por esse critério; na dúvida, [Opus]. Um item [Opus] BLOQUEADO duas vezes sobe para [Fable] uma vez. **Desde 2026-11-20 o Fable não é usado** (decisão do usuário): o item [Fable] vai para o Opus 5.5 com esforço xhigh. A marca [Fable] continua dizendo que o item é crítico. **[Sonnet]** (Sonnet 5.5, esforço high; decisão do usuário em 2026-12-04, para gastar menos): trabalho bem definido, de pouca superfície e com prova pronta (auditorias, diálogos e telas em TypeScript), sem código novo do motor que decida se a música sai igual. Um item [Sonnet] BLOQUEADO volta como [Opus].
10. **Escrever pouco e simples, e no lugar certo.** Este arquivo é lido inteiro por todo agente, então tem de continuar curto (menos de 25 KB). Ao terminar um item: tire o item da "Fila"; em `docs/LEVE-REGISTRO.md` acrescente o nome dele à lista "Feitos" e, no fim, uma seção do item com o que ficou pronto (duas ou três linhas), as medidas e as decisões tomadas; e em "Onde estamos" só corrija a linha que deixou de ser verdade. Itens novos entram na "Fila" em até três linhas. Medidas longas vão em `docs/EVIDENCE.md`, seção "9. The light version", em inglês como o resto. Em português simples.

## Como preparar e testar

- **Preparar** (uma vez por máquina ou sessão nova, cerca de 35 minutos): `bash tools/leve/setup.sh`. Baixa o compilador (Emscripten 4.0.7), o código do MuseScore 4.7.6, o HarfBuzz e a zlib para `.cache/leve/` (fora do Git), monta a pasta de dados e compila o motor e o motor de áudio. Rodar de novo é seguro e rápido.
- **Recompilar o motor** depois de mudar `tools/leve/engine/`: `bash tools/leve/setup.sh` de novo (só recompila o que mudou, e divide o motor em partes de novo). As ferramentas e a página usam o motor em partes (`.cache/leve/engine/split/`).
- **Comparar dois motores**: `node tools/leve/compare-engines.mjs <pasta do motor de antes>` abre 2437 arquivos (os do MuseScore e os testes dos importadores; no Docker, com o código do MuseScore inteiro) nos dois e compara os comandos de desenho byte a byte.
- **Ver uma partitura desenhada**: `node tools/leve/render.mjs <arquivo.mscz> <pasta de saída> --png [--pages N]`: os comandos de desenho de cada página (`page-N.json`), uma imagem (`page-N.png`) e uma linha com páginas, tempos e memória.
- **A página (app leve)**: `npm run dev:leve` abre em http://localhost:5174 (o motor e os dados vêm direto de `.cache/leve/`). `npm run build:leve` gera `dist-leve/` (o app, o motor em `engine/` e os dados em `res/` com `res/manifest.json`), para qualquer servidor estático; `npm run preview:leve` a serve com Brotli em http://127.0.0.1:4174.
- **Menus do app**: `node tools/leve/menus.mjs` escreve `leve/src/menuData.ts` e `leve/src/actionData.ts` a partir do código do MuseScore em `.cache/leve/ms/` (menus, títulos, atalhos e a tradução em português) e `leve/src/locales/<código>.data.ts` (os textos do MuseScore nos outros idiomas); `--check` só confere se estão em dia.
- **Medir a página**: `node tools/leve/measure-app.mjs [partitura.mscz ...]` (depois do `build:leve`): o que a página baixa com Brotli (`--no-brotli`, `--fast4g` para rede lenta), o tempo e a memória com a partitura aberta; `--play` mede depois de Tocar; `--breakdown`, para onde vai a memória. O Network do DevTools do Playwright guarda as respostas (+5 MB aberta, +19 MB tocando, com `triumph`): a memória de um usuário é a do `measure-release.mjs` (L5w). A primeira vez é lenta (comprime em `.cache/leve/br/`).
- **Conferir o que toca, sem som**: `node tools/leve/check-playback.mjs` (as notas enviadas ao motor de áudio contra o MIDI do app real, e os perfis de articulação contra os arquivos); `check-sound.mjs`: o som da fonte cortada por instrumento contra a inteira, amostra por amostra. Com `#log` no fim do endereço, os registros dos dois motores vão para o console.
- **Testes**: `npm test` (lógica) e `npm run test:e2e` (navegador). Só a versão leve: `npm run test:leve` (`tests/e2e/leve.spec.ts`, que serve `dist-leve/` sozinho).
- **Rede bloqueada**: se um download for recusado, não contorne: procure o mesmo num registro de pacotes (apt, npm, PyPI) ou num repositório público do MuseScore, como `setup.sh` faz com a zlib e o HarfBuzz. Se não houver, BLOQUEADO.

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

O **primeiro lançamento** (decisão do usuário em 2026-12-03) é **abrir, ver, tocar e exportar, e escrever notas**: Os acabamentos ficam em "Depois do lançamento". Se um item se mostrar grande demais para uma sessão, o agente faz a primeira parte, divide o resto em itens novos logo abaixo e marca só o que fez.

**Feitos:** a lista e o que cada um entregou estão em `docs/LEVE-REGISTRO.md`.

*Ordem (revista em 2026-12-04): a auditoria dos menus (L9g2), a entrada de notas inteira (L9h a L9j, L9f2, L9r, L5r2; o desenho de base e as provas de cada um estão nas seções L9 e L9a do registro), o celular (L7h, L5u) e o L8, que fecha o lançamento com o usuário.*

- [ ] **L9g2. Auditoria dos menus [Sonnet]**: conferir os 218 itens dos oito menus (`leve/src/menuData.ts`) e os botões das barras contra o que funciona no app leve e o que a fila já tem. Cada função que falta e não tem item vira item novo: na fila do lançamento se for entrada de notas, senão em "Depois do lançamento", com a marca de modelo da regra 9. Pronto: uma tabela em `docs/LEVE-REGISTRO.md` (item, funciona ou não, o item da fila que o cobre) e nenhuma função sem item.
- [ ] **L9h. Escrever pelo clique [Opus]**: na entrada de notas o clique põe a nota (Shift troca, Ctrl insere) e o botão direito a tira, como `handleClickInNoteInputMode`; a nota-sombra segue o mouse. Pronto: no navegador, em dois zooms, Shift+clique em cada cabeça de nota com a duração dela deixa o `.mscx` igual; a nota-sombra com o desenho da nota posta.
- [ ] **L9i. Escrever pelo toque [Opus]**: a barra adaptada ao toque (no celular, embaixo, com as letras C a B, as setas e a oitava, apagar, desfazer e refazer); o toque põe a nota como o clique, arrastar rola, o dedo segurado a tira. Pronto: com toque, em 820×1180 e 390×844, os cenários do L9a e do L9d pela barra dão `golden.json`; capturas.
- [ ] **L9j. Tocar o que foi escrito [Opus]**: a nota escrita ou mudada se ouve, e Tocar depois de escrever toca as notas novas (o `PlaybackModel` segue a partitura até o motor de áudio). Pronto: `check-playback.mjs`, parte nova: as notas mandadas depois de escrever, desfazer e colar iguais às da partitura salva e aberta de novo.
- [ ] **L9f2. Quiálteras > Outro… [Sonnet]**: o diálogo `tuplet-dialog` (`OtherTupletDialog`: a razão, o número, o colchete) e `custom-tuplet`, pelo menu da barra e por Adicionar > Quiálteras; hoje "Ainda não disponível". Prova: cenários no protótipo, como `tuplets-selection.json` (L9f).
- [ ] **L9r. O resto da entrada de notas [Opus]**: por duração (M), ritmo, re-altura, tempo real e inserir; intervalos (Alt+número), articulações (Shift+S, V, N, O), virar, enarmonia, repetir, colar metade, dobro e especial, trocar; "Personalizar barra" e Preferências > Entrada de notas; tablatura e percussão; as setas sobre letra, texto e articulação (L9d); as alças da ligadura posta por S numa nota e da ligadura de valor com saltos (L9e); colar de outra janela. O primeiro agente faz uma parte e divide o resto em itens logo abaixo, cada um com a sua marca (as partes de tela, como "Personalizar barra" e as Preferências, podem ser [Sonnet]).
- [ ] **L5r2. Entrada de notas pelo MIDI [Opus]**: as teclas na entrada de notas e Preferências > Entrada de notas > Dispositivos MIDI (detalhe: registro, "Depois do lançamento: o detalhe dos itens").
- [ ] **L7h. Os limites das abas guardadas num aparelho de verdade (com o usuário) [Opus]**: no PC, uma `triumph` guardada custa 2,9 MB no motor e uma `goldberg` 99 MB; a aba solta volta em 0,65 a 2,4 s (guardada, 0,12 s). Num Android pelo USB (`adb forward tcp:9222 localabstract:chrome_devtools_remote`, `adb reverse tcp:4174 tcp:4174`), `measure-switch.mjs --cdp=http://localhost:9222`; acertar `ENGINE_SCORES` e `ENGINE_BUDGET_MB` (L7g).
- [ ] **L5u. Blocos de áudio num celular de verdade (com o usuário) [Opus]**: no PC, nenhum bloco atrasado; com o áudio 6 vezes mais lento (emulado), atrasos desde o primeiro bloco (L5i). Android pelo USB, o `adb` como no L7h, e `measure-app.mjs --play --blocks --control --seconds=40 --cdp=http://localhost:9222`.
- [ ] **L8. Fechar o primeiro lançamento (com o usuário):** mostrar o que abre, toca, exporta e escreve, com as medidas, e combinar onde publicar.

### Depois do lançamento

Seguem no escopo (decisão de 2026-12-03); uma diferença que sobra vira item novo aqui. O detalhe de cada item até o L5r2 (as medidas, os arquivos e por onde começar) está em `docs/LEVE-REGISTRO.md`, seção "Depois do lançamento: o detalhe dos itens".

- [ ] **L2k36. Os espaços do grego e do cirílico de `segoe-greek` no `pdftotext` [Opus]**: linhas que o xpdf junta ou separa diferente do app.
- [ ] **L2k28. O "♭" e o "♮" num texto em Segoe UI [Opus]**: a fonte do Windows que o app usa para eles, e os avanços.
- [ ] **L2k12. O peso da tabela da Segoe UI [Opus]**: 123 KB com Brotli; baixar a parte fora do latim só quando usada.
- [ ] **L2k13. Os caracteres da Segoe UI que o L2k8 deixou de fora [Opus]**: os da direita para a esquerda e 21 que o gerador recusa.
- [ ] **L4t10. A tinta da Segoe UI nos textos das imagens SVG [Opus]**: o `svgImage.ts` ainda mede com a Selawik.
- [ ] **L4t8. A ordem de desenho dos elementos de mesmo z [Fable]**: em `svg-bounds-rest`, o PNG do app e o app leve.
- [ ] **L4t9. O texto no tamanho do pintor na tela e na impressão, conferido [Opus]**: com uma captura do app e o `QPrinter`.
- [ ] **L4w10. O ruído do Qt nos recortes do SVG exportado [Opus]**: 14 linhas de `svg-effects`.
- [ ] **L4w11. O PNG do Qt no SVG exportado [Opus]**: 2 linhas de `svg-effects`, só nos bytes.
- [ ] **L4w12. Os filtros do L4w6 no PDF [Opus]**: a máscara, o `feFlood` e o `hueRotate`.
- [ ] **L4t4. O traço de uma curva nos limites do SVG sem viewBox [Opus]**: 8 linhas de `svg-bounds`.
- [ ] **L4z6. As marcas índicas a 1/64 no SVG exportado [Opus]**: 31 linhas de `tx`, `ty` e `tw`.
- [ ] **L2h5. O stem darkening dos textos de menos de 2 pontos [Opus]**: pede o contorno dos glifos.
- [ ] **L2h6. O texto girado e o "3" itálico [Opus]**: o "gliss." de `triumph` e o "3" da FreeSerif.
- [ ] **L9b2. Menos páginas redesenhadas pelas linhas entre páginas [Opus]**: o L9b lista também as páginas das outras partes de toda linha (spanner) de uma página refeita; só o glissando, a curva de guitarra e a linha de nota são refeitos inteiros (`updateLineAttachPoints`). Em `Brassed_Up`, 903 de 1765 páginas listadas sem mudança; a nota em 2 páginas em 24 de 30.
- [ ] **L9c2. Uma nota mais rápida no navegador [Opus]**: da tecla ao desenho, mediana 63 ms (`check-note-input-app.mjs`), dos quais 12,5 ms até a resposta do worker; o resto é pedir o JSON da página e desenhá-la inteira. Medir onde vai e cortar.

## Decisões tomadas

- 2026-11-15 (usuário): a versão leve tem de ter as mesmas funções do protótipo; mesmas funções com desenho próprio; primeira entrega é abrir, ver, tocar e exportar; o que pesa no protótipo são as quatro coisas (demora para abrir, memória, interface difícil de ajustar, caro de desenvolver); o trabalho roda sozinho, e o usuário só é chamado quando a decisão for dele.
- 2026-11-15 (usuário): economizar sem perder qualidade (regra 8); o modelo de cada item, na regra 9.
- 2026-11-16 (usuário): a direção visual do app é a B, "Trilho", a mais próxima da arrumação do MuseScore. As outras duas (A e C) ficam em `.impeccable/mocks/leve/`, só como registro.
- 2026-11-16 (usuário): som mais leve primeiro (L5d e L5h à frente da fila; fonte de som menor, que muda o som, só se ele pedir).

- 2026-11-17 (usuário): o essencial é tudo o que o protótipo faz; nenhum item vai para depois do L8, que fecha a fila. A lista "Feitos" e as decisões técnicas de 2026-11-15 estão em `docs/LEVE-REGISTRO.md`, e valem.
- 2026-11-19 (usuário): o app leve passa a usar a paleta nova do Notavia, "Cobalto e tangerina" (a mesma da landing, em `DESIGN.md`), no lugar do teal e amarelo (item L3l).
- 2026-11-20 (usuário): a Arial Narrow usa a Liberation Sans Narrow, mesmo com a licença GPL-2 com exceção de fonte (o app já é GPL-3); as outras fontes seguem só com licenças livres como a SIL OFL (item L2l).
- 2026-11-20 (usuário): os itens [Fable] rodam com o Opus 5.5 no esforço xhigh, e não com o Fable 5.2 (regra 9).
- 2026-11-20 (usuário): contas opcionais. Sem conta, o app segue como hoje (convidado); com conta, as partituras ficam na nuvem, em qualquer aparelho, e o convidado que cria a conta leva o que já fez. Entrar sem senha: link por e-mail ou conta do Google. Compartilhar: link para ver e ouvir sem conta, fazer uma cópia, editar junto e página pública. Guardado no servidor próprio do usuário (perguntar os detalhes dele ao planejar). Entra depois do L8, como uma das próximas fatias. Mais tarde, anúncios de afiliados (Mercado Livre, Amazon, Shopee): saber o instrumento da pessoa pelos instrumentos das partituras e por uma pergunta opcional ao criar a conta, com aviso e opção de desligar (LGPD).
- 2026-11-22 (usuário): os acabamentos de imagem SVG dentro da partitura (L4w7, L4z2, L4t e o que se dividir deles) vão para o fim da fila, sem sair do escopo (hoje em "Depois do lançamento").
- 2026-11-25 (usuário): o jeito que o L7e escolher para guardar as partituras abertas não pode atrapalhar as contas de 2026-11-20 (partituras no servidor e editar junto).
- 2026-11-17 (usuário): a interface é didática e se explica sozinha, sem mudar os nomes, os menus, os atalhos nem os fluxos do MuseScore (`PRODUCT.md`, "Light Version").
- 2026-12-01 (usuário): os acabamentos seguem igualando até o pixel, sem teto de diferença: uma diferença que sobra continua virando item novo, mesmo sem data para a fila acabar.
- 2026-11-28 (usuário): os itens que pedem um celular de verdade (L7h e L5u) vão para o fim da fila, logo antes do L8, para medir tudo no aparelho de uma vez; o trabalho segue sozinho com os outros.
- 2026-12-03 (usuário): lançar o mais rápido possível. O primeiro lançamento é abrir, ver, tocar e exportar, e escrever notas (o L9 planeja); depois vêm a medição no celular (L7h, L5u) e o L8. Os acabamentos e o MIDI (L5r2) vão para "Depois do lançamento", sem sair do escopo. Troca a ordem de 2026-11-17 e de 2026-12-01.
- 2026-12-03 (usuário): no impresso, o "ზშწⴕⴡႰႢ" de `segoe-far` que o xpdf junta (a Leland em Type3 pelo Chromium) fica como diferença conhecida, como o "∕"; não vira item novo (L2k35).
- 2026-12-04 (usuário): a entrada de notas tem de estar completa no primeiro lançamento: o L9f2, o L9r e o L5r2 (MIDI) entram na fila do lançamento, antes do celular. O L9b2 e o L9c2 (velocidade) ficam depois.
- 2026-12-04 (usuário): uma auditoria dos menus (L9g2) põe na fila toda função que ainda não tem item.
- 2026-12-04 (usuário): itens que o Sonnet 5.5 faz bem rodam com ele, no esforço high (marca [Sonnet], regra 9).

As decisões que cada item tomou estão em `docs/LEVE-REGISTRO.md`, por item. Elas valem: antes de mudar algo que um item anterior fez, procure lá (Grep pelo assunto).

## Onde estamos

Resumo do que existe hoje; o histórico e as medidas de cada item estão em `docs/LEVE-REGISTRO.md`.

- **O motor** (`tools/leve/engine/`, 2,03 MB com Brotli; cada importador, exportador, o código de tocar e o de editar, com os seus dados, numa parte baixada só quando usada, de 2 a 206 KB) abre os arquivos do MuseScore (também das versões 1 e 2 e a pasta `.mscx`), MusicXML, Guitar Pro e Power Tab, MEI, TablEdit, MIDI, Band-in-a-Box, MuseData, Bagpipe Music Writer, Capella, Overture e MNX, e devolve os comandos de desenho. Grava `.mscz`, a pasta `.mscx`, MusicXML, MIDI, MEI, MNX, LRC, Braille, PDF, PNG e SVG, pelo motor de áudio WAV, MP3, OGG, FLAC e AAC, e o vídeo MP4 (3 MB baixados só ao exportar). Toca pelo motor de áudio do protótipo, com o mixer, e o grava. Edita as partes (L7a) e as notas, pelo painel Braille (L3f2) e pelas ações do MuseScore (`leve_action`, L9a, L9d a L9g: N, durações, letras, Delete, pausas, acidentes, alturas, acordes, vozes, ligaduras, o ponto numa seleção, W, Q, quiálteras, copiar, recortar e colar), com Desfazer e Refazer (L7c). Guarda abertas as partituras das abas (até 4 e 128 MB): a que volta é a mesma, como estava (L7e, L7f); a solta pelo limite volta refeita, com as teclas do Braille num layout só onde dá (L7g a L7p).
- **O app** (`leve/`) tem a casca da direção B: início com recentes, abas, rolagem e zoom de 5% a 1600%, os oito menus do MuseScore (218 itens, a maioria ainda desligada), trilho de painéis e barra de status; Editar > Preferências (Geral, Tela, Partitura, Áudio e MIDI, Vídeo, Importar e Braille), guardadas no navegador; as partes em abas (criar, duplicar, renomear, redefinir, excluir, desfazer e refazer) e o "não salvo"; Abrir, Salvar, Salvar como, Salvar uma cópia, Exportar e Imprimir; tocar, com cursor, velocidade, laço, metrônomo, contagem e o Mixer inteiro; a seleção pelo clique, teclado, arrasto e toque (L5j a L5j3); a entrada de notas pela barra do MuseScore, pelas teclas e por Adicionar > Notas (L9c a L9f: N, durações, ponto, letras, Delete, Esc, Desfazer, pausas, acidentes, setas, acordes, vozes, ligaduras, W, Q, Ctrl+2 a Ctrl+9 e o menu de quiálteras; Adicionar > Linhas > Ligadura de expressão e Adicionar > Quiálteras); Editar > Recortar, Copiar, Colar e Apagar, com Ctrl+X, Ctrl+C, Ctrl+V, Del e Backspace (L9g; a área de transferência vale entre as abas); o painel Braille, com a entrada de seis teclas (L3f a L3f4); o painel Layout e o diálogo Instrumentos (L5l a L5l9); sete idiomas (além do inglês e do português, baixados só por quem os usa); computador, tablet e celular; instalável como app. O detalhe de cada parte está no registro.
- **Igual ao MuseScore real:** os importadores abrem como o app (MIDI 101 de 101, Overture 154 de 154, MNX 74 de 74, Capella 27 de 32 e os outros) e as opções de importação também; o MusicXML e o MIDI exportados saem iguais aos do app, o SVG em 2269 de 2300 linhas, o áudio a -106 dB e o vídeo com os quadros dele. Os números de cada um: registro, seção "Onde estamos: os números".
- **Peso, com `triumph.mscz`:** a página baixa 3,35 MB com Brotli, mostra a página 1 em 0,6 s e usa de 147 a 153 MB ao abrir; tocar baixa mais 10,5 MB e leva a uns 320 MB, e um minuto depois de parar volta a uns 140 MB. O protótipo baixa 21,7 MB só de motor e usa de 390 a 560 MB. O detalhe: a mesma seção do registro.
- **Rede lenta (Fast 4G do Chrome):** motor pronto em 3,6 s; `triumph` desenhada 3,1 s depois de aberta; o primeiro som 12 s após o clique.
- **Não medido:** cache, aparelho de verdade.
