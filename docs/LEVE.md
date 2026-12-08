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
4. **Skill impeccable** (`.claude/skills/impeccable/SKILL.md`) em todo trabalho de interface. É tela de uso (modo Operate): clareza, padrões conhecidos, teclado e toque. Antes de editar interface, ler `reference/craft-floor.md`. Conferir pelo resultado desenhado, em 1600×1000 (computador), 820×1180 (tablet) e 390×844 (celular). **Nenhum defeito vai adiante** (decisão do usuário em 2026-12-06): todo agente pode mudar o que for preciso, com a impeccable, e corrige no próprio item cada aviso do gancho da impeccable nos arquivos que tocar (também os de autoria desconhecida) e cada defeito que achar; só silencia um aviso que for falso, com o motivo.
5. **Leve é requisito, e se mede.** Todo item que muda o que a página baixa ou guarda na memória registra na seção do item em `docs/LEVE-REGISTRO.md`: o tamanho baixado (comprimido) e a memória com `tests/fixtures/canvas/triumph.mscz` aberta. O que não é preciso para a primeira tela é baixado depois (por exemplo, as fontes de música que a partitura não usa).
6. **Mudanças no código do MuseScore são patches** em `tools/leve/engine/patches/` (aplicados por `tools/leve/setup.sh`), pequenos e com o motivo. O código novo do motor fica em `tools/leve/engine/`. Tudo é GPL-3.0, como o resto.
7. **Um item por agente, um commit por item**, com os testes passando, só dos caminhos do item. Na nuvem, push do branch da sessão depois do commit. No computador do usuário, sem push. Não mexer em `landing/`, em `tools/engine-probe/` nem em `main`.
8. **Orçamento por item** (decisão do usuário em 2026-11-15: gastar o mínimo sem perder qualidade). Um item fecha quando o critério de "pronto" dele é atendido, não quando tudo ficou perfeito. O que sobrar vira item novo na fila, com os números medidos, e o agente segue. Três tentativas sem avanço no mesmo problema: BLOQUEADO, com o que foi tentado. Não ler arquivos grandes inteiros, não recompilar sem motivo (cada build do motor custa minutos), e não refazer o que um commit anterior já fez. Igualar um detalhe ao MuseScore além do que o item pede não é do item.
9. **Qual modelo faz o quê** (decisão do usuário em 2026-11-15). Cada item da fila traz **[Opus]** ou **[Fable]**. **[Opus]** (Opus 5.5, esforço high) é o padrão: trabalho bem especificado, que se confere por teste, medida ou captura. **[Fable]** (Fable 5.2) só para o que é crítico: onde um erro fica escondido e sai caro depois (código C++ novo do motor que decide se a música sai igual, a ligação com o motor de áudio, um desenho de base que todo o resto vai usar). Quem cria um item marca o modelo por esse critério; na dúvida, [Opus]. Um item [Opus] BLOQUEADO duas vezes sobe para [Fable] uma vez. **Desde 2026-11-20 o Fable não é usado** (decisão do usuário): o item [Fable] vai para o Opus 5.5 com esforço xhigh. A marca [Fable] continua dizendo que o item é crítico. **[Sonnet]** (Sonnet 5.5, esforço high; decisão do usuário em 2026-12-04, para gastar menos): trabalho bem definido, de pouca superfície e com prova pronta (auditorias, diálogos e telas em TypeScript), sem código novo do motor que decida se a música sai igual. Um item [Sonnet] BLOQUEADO volta como [Opus]. **Desde 2026-12-05** (decisão do usuário, para gastar o mínimo) todo agente roda no esforço medium: [Opus] e [Fable] com o Opus 5.5, [Sonnet] com o Sonnet 5.5.
10. **Escrever pouco e simples, e no lugar certo.** Este arquivo é lido inteiro por todo agente, então tem de continuar curto (menos de 25 KB). Ao terminar um item: tire o item da "Fila"; em `docs/LEVE-REGISTRO.md` acrescente o nome dele à lista "Feitos" e, no fim, uma seção do item com o que ficou pronto (duas ou três linhas), as medidas e as decisões tomadas; e em "Onde estamos" só corrija a linha que deixou de ser verdade. Itens novos entram na "Fila" em até três linhas. Medidas longas vão em `docs/EVIDENCE.md`, seção "9. The light version" (em inglês). Em português simples.

## Como preparar e testar

- **Preparar** (uma vez por máquina ou sessão nova, cerca de 35 minutos): `bash tools/leve/setup.sh`. Baixa o compilador (Emscripten 4.0.7), o MuseScore 4.7.6, o HarfBuzz e a zlib para `.cache/leve/` (fora do Git) e compila o motor e o motor de áudio. Rodar de novo é seguro e rápido.
- **Recompilar o motor** depois de mudar `tools/leve/engine/`: `bash tools/leve/setup.sh` de novo (só recompila o que mudou, e divide o motor em partes de novo). As ferramentas e a página usam as partes em `.cache/leve/engine/split/`.
- **Comparar dois motores**: `node tools/leve/compare-engines.mjs <pasta do motor de antes>` abre 2437 arquivos (os do MuseScore e os dos importadores; no Docker) nos dois e compara os comandos de desenho byte a byte.
- **Ver uma partitura desenhada**: `node tools/leve/render.mjs <arquivo.mscz> <pasta de saída> --png [--pages N]`: os comandos de desenho de cada página (`page-N.json`), uma imagem (`page-N.png`) e uma linha com tempos e memória.
- **A página (app leve)**: `npm run dev:leve` abre em http://localhost:5174. `npm run build:leve` gera `dist-leve/` (o app, o motor em `engine/` e os dados em `res/` com `res/manifest.json`), para qualquer servidor estático; `npm run preview:leve` a serve com Brotli em http://127.0.0.1:4174.
- **Menus do app**: `node tools/leve/menus.mjs` escreve `leve/src/menuData.ts` e `leve/src/actionData.ts` a partir do código do MuseScore em `.cache/leve/ms/` (menus, títulos, atalhos e a tradução em português) e `leve/src/locales/<código>.data.ts` (os textos do MuseScore nos outros idiomas); `--check` só confere se estão em dia.
- **Medir a página**: `node tools/leve/measure-app.mjs [partitura.mscz ...]` (depois do `build:leve`): o que a página baixa com Brotli (`--no-brotli`, `--fast4g` para rede lenta), o tempo e a memória com a partitura aberta; `--play` mede depois de Tocar; `--breakdown`, para onde vai a memória. A memória de um usuário é a do `measure-release.mjs` (L5w). A primeira vez é lenta (comprime em `.cache/leve/br/`).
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

O **primeiro lançamento** (decisão do usuário em 2026-12-03) é **abrir, ver, tocar e exportar, e escrever notas**; os acabamentos ficam em "Depois do lançamento". Item grande demais: o agente faz a primeira parte e divide o resto em itens novos logo abaixo.

**Feitos:** a lista e o que cada um entregou estão em `docs/LEVE-REGISTRO.md`.

*Ordem (revista em 2026-12-04): a partitura nova (L10a) e os compassos (L10b) estão feitos; agora o guia da primeira partitura (L11), o celular (L7h, L5u) e o L8, que fecha o lançamento com o usuário.*

- [ ] **L11. Guia "Sua primeira partitura" [Opus]** (decisão do usuário em 2026-12-07; mockups do L11a aprovados, `.impeccable/mocks/leve/guia/`, commit d5781f8): construir como nos mockups e em `passos.md`, com véu leve (30%, tudo clicável), Próximo sempre ativo e a faixa do Início com ×. **Completo** (uns 11 passos): acrescentar aos 7 de `passos.md` título, tom e compasso no assistente, outras durações e pausa, subir e descer a nota e a oitava, e acrescentar compassos. Um passo a passo em balões sobre a tela real, que espera o usuário fazer cada passo. Abre sozinho só na primeira visita; Pular e Fechar a qualquer hora, e não volta sozinho; reabre quantas vezes quiser pela Ajuda e pelo início. Nas três telas, com teclado e toque, nos sete idiomas. Pronto: o guia inteiro percorrido nas três telas, até a partitura salva.
- [ ] **L7h. Os limites das abas guardadas num aparelho de verdade (com o usuário) [Opus]**: medir num Android pelo USB e acertar `ENGINE_SCORES` e `ENGINE_BUDGET_MB` (L7g). As medidas no PC e os comandos: registro, L9r11, "Detalhe movido de docs/LEVE.md".
- [ ] **L5u. Blocos de áudio num celular de verdade (com o usuário) [Opus]**: medir os blocos atrasados num Android pelo USB (L5i). As medidas no PC e os comandos: registro, L9r11, "Detalhe movido de docs/LEVE.md".
- [ ] **L8. Fechar o primeiro lançamento (com o usuário):** mostrar o que abre, toca, exporta e escreve, com as medidas, e combinar onde publicar.

### Depois do lançamento

Seguem no escopo (decisão de 2026-12-03); uma diferença que sobra vira item novo aqui. O detalhe de cada item até o L5r2 está em `docs/LEVE-REGISTRO.md`, seção "Depois do lançamento: o detalhe dos itens"; o dos L10a a L10t (as funções dos menus que faltavam, auditoria L9g2), na seção L9g2.

- [ ] **L10a2. Nova partitura a partir de modelo [Opus]**: a aba "Criar a partir de modelo" do diálogo (`CreateFromTemplatePage`, `TemplatesModel`, a prévia) e o modo lembrado (`updatePreferredScoreCreationMode`); os `.mscx` dos modelos iguais aos do app (registro, L10a).
- [ ] **L5r4. MMC pelo teclado MIDI [Opus]**: Play, Pause, Stop e Locate por mensagens de sistema exclusivo (`MidiRemote::processMMC`, `mmcdecoder.cpp`); pede a permissão "sysex" do Web MIDI, com aviso mais forte do navegador (registro, L5r3).
- [ ] **L9k2. A nota-sombra do Teclado de piano [Opus]**: o mouse sobre uma tecla, na entrada de notas, mostra a nota-sombra dela (`showShadowNoteForMidiPitch`, que o motor não tem; registro, L9k).
- [ ] **L9r19b. O arrastar das alças pelo protótipo [Sonnet]**: com o build do protótipo (`npm run dev:wasm`), o cenário `drag:` do `run-prototype-keys.mjs` em `base.mscz` e o `.mscx` igual ao do `check-note-input.mjs` (registro, L9r12 e L9r19); "Ajustar à grade" vai com o L10h.
- [ ] **L10c. Texto na partitura [Opus]**: o modo de editar texto e Adicionar > Texto (título, texto de pauta e de sistema, dinâmica, ensaio, andamento). Provar também "Dinâmicas afetam" (L9r13) pelo `.mscx`. E colar texto de outro programa no texto editado (`pasteIntoTextEdit`, a sílaba na letra; o evento `paste` do L9r9), e o `frame-text` do menu de contexto dos quadros (registro, L10b).
- [ ] **L10d. Linhas [Opus]**: crescendo, diminuendo, oitavas e linha ancorada em nota. Provar também "Dinâmicas afetam" nos crescendos (L9r13).
- [ ] **L10e. Letras [Opus]**: Adicionar > Letras (Ctrl+L) e Copiar letras.
- [ ] **L10f. Cifras, baixo cifrado, digitação e diagramas [Opus]**: Adicionar > Texto e Acordes, Converter cifras. Provar também "Nunca preencher os diagramas" (L9r13).
- [ ] **L10g. Paletas [Opus]**: o painel (F9), a Paleta principal, aplicar uma célula; ornamentos, barras, claves.
- [ ] **L10h. Propriedades [Opus]**: o Inspetor (F8), visibilidade e os diálogos de propriedades.
- [ ] **L10i. Histórico, Encontrar, navegação e filtro de seleção [Opus]**: os dois painéis, Ctrl+F, selecionar semelhantes, menu de contexto (com Adicionar > Imagem nos quadros, o `add-image` que o L10b deixou pronto).
- [ ] **L10j. Estilo [Opus]**: Formatar > Estilo (as páginas), Carregar e Salvar estilo.
- [ ] **L10k. Página, sistemas e quebras [Opus]**: Definições da página, Compassos por sistema, Espaçamento, redefinições, quebras.
- [ ] **L10l. Ferramentas [Opus]**: Transpor, Explodir, Implodir, Vozes, barras, reescrever alturas, reagrupar ritmos.
- [ ] **L10m. Exibir, zoom e tom de concerto [Opus]**: Visualizar > Exibir, a visão contínua, a lista de zoom e o tom de concerto.
- [ ] **L10n. Navegador e Linha do tempo [Opus]**: os dois painéis.
- [ ] **L10o. Arquivo: o resto [Opus]**: Propriedades do projeto, Salvar seleção e Sair.
- [ ] **L10p. Contas, nuvem e publicar (com o usuário) [Opus]**: Salvar na nuvem, Publicar, Compartilhar, Converter arquivo, a área Publicar.
- [ ] **L10q. Plugins [Opus]**: Plugins > Gerenciar e a página do início (os plugins do MuseScore são QML).
- [ ] **L10r. Preferências restantes [Sonnet]**: Aparência, Atalhos, Pastas, Avançado e o salvamento automático.
- [ ] **L10s. Configuração de reprodução e Áreas de trabalho [Sonnet]**: o diálogo, as áreas e o seletor da barra de status.
- [ ] **L10t. Ajuda e Sobre [Sonnet]**: atualizações, diagnóstico, Sobre, acessibilidade, F1, configurações de fábrica e Aprender.
- [ ] **L9r16. Os outros avisos coloridos da tela [Opus]**: a nota que a harpa não toca pelo diagrama de pedais (`TDraw` da nota) e a cifra mal escrita (`Harmony::curColor`), que o MuseScore também só pinta fora da impressão; pelo `showWarnings` do L9r15. Os de Visualizar > Exibir (traste em conflito, compasso irregular) vão com o L10m.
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
- [ ] **L9b2. Menos páginas redesenhadas pelas linhas entre páginas [Opus]**: o L9b lista páginas das outras partes de toda linha de uma página refeita (detalhe: registro, L9g2).
- [ ] **L9c2. Uma nota mais rápida no navegador [Opus]**: da tecla ao desenho, mediana 63 ms, 12,5 ms até o worker; o resto é o JSON da página e o desenho. Medir e cortar.

## Decisões tomadas

- 2026-11-15 (usuário): a versão leve tem de ter as mesmas funções do protótipo; mesmas funções com desenho próprio; primeira entrega é abrir, ver, tocar e exportar; o que pesa no protótipo são as quatro coisas (demora para abrir, memória, interface difícil de ajustar, caro de desenvolver); o trabalho roda sozinho, e o usuário só é chamado quando a decisão for dele.
- 2026-11-15 (usuário): economizar sem perder qualidade (regra 8); o modelo de cada item, na regra 9.
- 2026-11-16 (usuário): a direção visual do app é a B, "Trilho", a mais próxima da arrumação do MuseScore (as outras, A e C, em `.impeccable/mocks/leve/`).

- 2026-11-17 (usuário): o essencial é tudo o que o protótipo faz; nenhum item vai para depois do L8, que fecha a fila. A lista "Feitos" e as decisões técnicas de 2026-11-15 estão em `docs/LEVE-REGISTRO.md`, e valem.
- 2026-11-20 (usuário): os itens [Fable] rodam com o Opus 5.5 no esforço xhigh, e não com o Fable 5.2 (regra 9).
- 2026-11-20 (usuário): contas opcionais: sem conta, o app segue como hoje; com conta, as partituras ficam na nuvem, em qualquer aparelho, e o convidado leva o que já fez; compartilhar por link, copiar, editar junto e página pública; no servidor próprio do usuário (perguntar os detalhes ao planejar, L10p). Anúncios de afiliados mais tarde, com aviso e opção de desligar (LGPD); o texto inteiro: registro, L9g2.
- 2026-11-25 (usuário): o jeito que o L7e escolher para guardar as partituras abertas não pode atrapalhar as contas de 2026-11-20 (partituras no servidor e editar junto).
- 2026-11-17 (usuário): a interface é didática e se explica sozinha, sem mudar os nomes, os menus, os atalhos nem os fluxos do MuseScore (`PRODUCT.md`, "Light Version").
- 2026-12-01 (usuário): os acabamentos seguem igualando até o pixel, sem teto de diferença: uma diferença que sobra continua virando item novo, mesmo sem data para a fila acabar.
- 2026-12-03 (usuário): lançar o mais rápido possível. O primeiro lançamento é abrir, ver, tocar e exportar, e escrever notas (o L9 planeja); depois vêm a medição no celular (L7h, L5u) e o L8. Os acabamentos e o MIDI (L5r2) vão para "Depois do lançamento", sem sair do escopo. Troca a ordem de 2026-11-17 e de 2026-12-01.
- 2026-12-04 (usuário): a entrada de notas tem de estar completa no primeiro lançamento: o L9f2, o L9r e o L5r2 (MIDI) entram na fila do lançamento, antes do celular. O L9b2 e o L9c2 (velocidade) ficam depois.
- 2026-12-04 (usuário): itens que o Sonnet 5.5 faz bem rodam com ele, no esforço high (marca [Sonnet], regra 9).
- 2026-12-04 (usuário): a partitura nova (L10a) e os compassos (L10b) entram no lançamento, depois da entrada de notas, para escrever uma música do zero.
- 2026-12-05 (usuário): para gastar o mínimo, todo agente Opus 5.5 roda no esforço medium, também os itens [Fable] e as retentativas; os [Sonnet] seguem com o Sonnet 5.5, no esforço medium. Troca os esforços da regra 9.
- 2026-12-07 (usuário, L11a): mockups do guia aprovados; véu leve, Próximo sempre ativo, faixa do Início com ×; o guia é completo (título, tom e compasso, durações e pausa, alturas e oitava, compassos), não só o mínimo de 7 passos.
- 2026-12-07 (usuário): antes do lançamento entra um guia em balões que ensina, passo a passo, a criar a primeira partitura (L11). Abre sozinho na primeira visita, pode ser pulado, e pode ser aberto de novo quantas vezes o usuário quiser. Antes de construir, mockups feitos com a impeccable vão ao usuário para aprovar (L11a).
- 2026-12-06 (usuário): o L9r19b (o arrastar das alças comparado com o protótipo) vai para "Depois do lançamento": não há build do protótipo nesta máquina, e o arrastar já está conferido pelo código do MuseScore.
- 2026-12-06 (usuário): todo agente pode mudar o que for preciso junto com a skill impeccable, e nunca deixa um defeito ir adiante: os avisos da impeccable e os defeitos achados são corrigidos no próprio item (regra 4).
- 2026-12-04 (usuário, L9g2): a auditoria dos menus pôs na fila toda função sem item: as que faltavam viraram o L9k (lançamento) e o L10a a L10t, no começo de "Depois do lançamento"; Novo e Compassos ficam lá, mas sem eles o app não escreve do zero (ver o relatório do L9g2).

As decisões que cada item tomou estão em `docs/LEVE-REGISTRO.md`, por item, e seis decisões antigas do usuário, de itens já feitos, na seção "Decisões do usuário movidas de `docs/LEVE.md`". Elas valem: antes de mudar algo que um item anterior fez, procure lá (Grep pelo assunto).

## Onde estamos

Resumo do que existe hoje; o histórico e as medidas de cada item estão em `docs/LEVE-REGISTRO.md`.

- **O motor** (`tools/leve/engine/`, 2,03 MB com Brotli; cada importador, exportador, o código de tocar e o de editar numa parte baixada só quando usada, de 2 a 206 KB) abre os arquivos do MuseScore (também das versões 1 e 2 e a pasta `.mscx`), MusicXML, Guitar Pro e Power Tab, MEI, TablEdit, MIDI, Band-in-a-Box, MuseData, Bagpipe Music Writer, Capella, Overture e MNX, e devolve os comandos de desenho. Grava `.mscz`, a pasta `.mscx`, MusicXML, MIDI, MEI, MNX, LRC, Braille, PDF, PNG, SVG, WAV, MP3, OGG, FLAC, AAC e o vídeo MP4. Toca pelo motor de áudio do protótipo, com o mixer, e o que se escreve toca na hora (L9j). Edita as partes (L7a) e as notas, pelo painel Braille (L3f2) e pelas ações do MuseScore (`leve_action`, L9a, L9d a L9h), com Desfazer e Refazer (L7c). Guarda abertas as partituras das abas (até 4 e 128 MB): a solta pelo limite volta refeita (L7e a L7p).
- **O app** (`leve/`) tem a casca da direção B: início com recentes, Arquivo > Novo com o assistente de Nova partitura (L10a), Adicionar > Compassos e Quadros, separar, juntar e remover compassos (L10b), abas, rolagem e zoom de 5% a 1600%, os oito menus do MuseScore (218 itens; 77 funcionam, L9g2, L9f2, L9r4, L9r10, L5r2, L9k, L10a e L10b, e Adicionar > Intervalos, L9r), trilho de painéis e barra de status; Editar > Preferências (10 das 15 páginas), as partes em abas, o "não salvo"; Abrir, Salvar, Salvar como, Salvar uma cópia, Exportar e Imprimir; tocar, com cursor, velocidade, laço, metrônomo, contagem e o Mixer inteiro; a seleção pelo clique, teclado, arrasto e toque (L5j a L5j3); a entrada de notas pela barra do MuseScore, pelas teclas, por Adicionar > Notas, pelo clique, pelo toque, pelo teclado MIDI (com o tempo real e os itens MIDI de Reprodução e das Preferências, L5r2, e o Mapeamento MIDI, L5r3) e pelo Teclado de piano (L9k), com os métodos, a tablatura (e Editar cordas, L9r11), o painel Percussão (Layout, prévia de notação, Personalizar kit, aberto e fechado sozinho, e o menu da nota-sombra, L9r17 a L9r22) e o painel antigo, Ferramentas de bateria (L9r23) e as alças das ligaduras (L9c a L9i e L9r a L9r15; o que cada um fez: registro); Editar > Recortar, Copiar, Colar e Apagar (L9g), Colar metade e dobro da duração, colar especial e Trocar com a área de transferência, e colar o que outra janela do app copiou, pela área de transferência do sistema (L9r4), e uma imagem de outro programa (L9r9); o painel Braille, com a entrada de seis teclas (L3f a L3f4); o painel Layout e o diálogo Instrumentos (L5l a L5l9); sete idiomas (baixados só por quem os usa); computador, tablet e celular; instalável como app. O detalhe de cada parte está no registro.
- **Igual ao MuseScore real:** os importadores abrem como o app (MIDI 101 de 101, Overture 154 de 154, MNX 74 de 74, Capella 27 de 32 e os outros) e as opções de importação também; o MusicXML e o MIDI exportados saem iguais aos do app, o SVG em 2269 de 2300 linhas, o áudio a -106 dB e o vídeo com os quadros dele (registro, "Onde estamos: os números").
- **Peso, com `triumph.mscz`:** a página baixa 3,35 MB com Brotli, mostra a página 1 em 0,6 s e usa de 147 a 153 MB; tocar baixa mais 10,5 MB e leva a uns 320 MB, que voltam a uns 140 MB um minuto depois. O protótipo baixa 21,7 MB só de motor e usa de 390 a 560 MB.
- **Rede lenta (Fast 4G):** motor em 3,6 s; `triumph` desenhada 3,1 s depois; o primeiro som em 12 s.
- **Não medido:** cache e aparelho de verdade.
