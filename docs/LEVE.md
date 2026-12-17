# Plano: a versão leve do Melodraft

Até 2026-12-16 o projeto se chamava Notavia: o registro e as decisões antigas usam esse nome.

Pedido do usuário em 2026-11-15. O protótipo (o MuseScore Studio inteiro em WebAssembly, com o Qt) continua existindo para quem precisa dele, mas é pesado: demora para abrir, usa memória demais em tablet e celular, a interface dele não dá para redesenhar, e cada mudança custa um build longo. A versão leve tem de ter **as mesmas funções do protótipo**, com outra construção.

**Roda sozinho com `/leve`**: um agente novo por item da "Fila" (modelo: regra 9). Este arquivo é o único que o orquestrador e os agentes precisam ler inteiro. `docs/PARIDADE.md` (400 KB) e `docs/EVIDENCE.md` (725 KB) são do protótipo: procure neles só o trecho de que precisar.

## Como ela é feita

Três peças:

1. **O motor**: o código de notação do próprio MuseScore Studio 4.7.6 (`src/engraving`), compilado para WebAssembly **sem o Qt**. Ele abre o arquivo, calcula a página e as edições, e devolve o que desenhar. Fica em `tools/leve/engine/`. Por isso a gravura e os arquivos `.mscz` são os mesmos do protótipo, sem reescrever a lógica musical. O código de cada importador, exportador e o de tocar fica numa parte à parte (`leve_engine.<parte>.wasm`), baixada só quando usada: `tools/leve/split-engine.mjs` divide o motor depois de cada build, e um formato novo entra na lista `PARTS` de lá.
2. **A página**: a interface inteira em TypeScript e HTML, desenhada com a skill impeccable. Ela desenha a partitura num canvas a partir dos comandos do motor (`leve/src/draw.ts`). O app fica em `leve/` (Vite próprio); o motor roda num worker (`leve/src/engine.worker.ts`).
3. **O som**: o motor de áudio que o protótipo já usa (`MuseAudio.js`, separado do app), reaproveitado com dois patches de memória (`tools/leve/engine/patches/audio/`). Roda num AudioWorklet e conversa direto com o worker do motor, com as mensagens do próprio MuseScore (`tools/leve/engine/leveplayback.cpp`, `leve/src/audio.ts`). Ele e a fonte de som só são baixados no primeiro Tocar.

O código antigo com Verovio (`src/`) fica guardado como está. Nada é apagado (decisão de 2026-11-05). A versão leve não usa o Verovio: com ele o desenho nunca seria igual e cada função teria de ser reescrita à mão.

## Regras

1. **Mesmas funções, desenho próprio** (decisão do usuário em 2026-11-15). Os menus, os nomes e os atalhos são os do MuseScore Studio. A aparência é do Melodraft, feita com a impeccable, pensada desde o começo para computador, tablet e celular. Não copiar a tela do Qt.
2. **"Igual" se prova comparando.** A música tem de sair igual à do protótipo: mesmas posições na página, mesmo arquivo salvo, mesmo resultado de cada ação. Compare com o protótipo (`npm run dev:wasm`, quando houver o build) ou com resultados gravados em `tests/fixtures/`. Diga no relatório o que foi comparado e o que só seguiu o código-fonte.
3. **Decidir sem perguntar.** Numa escolha técnica ou de desenho, siga o código do MuseScore, a recomendação da impeccable e os padrões já usados aqui, escreva a decisão na seção do item em `docs/LEVE-REGISTRO.md` e siga. Só devolva **PRECISA_DO_USUARIO** para: conta, senha ou pagamento; apagar trabalho já feito; tirar uma função do escopo; ou uma escolha de produto que mude o que o usuário vai ver de forma que ele não pediu.
4. **Skill impeccable** (`.claude/skills/impeccable/SKILL.md`) em todo trabalho de interface. É tela de uso (modo Operate): clareza, padrões conhecidos, teclado e toque. Antes de editar interface, ler `reference/craft-floor.md`. Conferir pelo resultado desenhado, em 1600×1000 (computador), 820×1180 (tablet) e 390×844 (celular). **Nenhum defeito vai adiante** (decisão do usuário em 2026-12-06): todo agente pode mudar o que for preciso, com a impeccable, e corrige no próprio item cada aviso do gancho da impeccable nos arquivos que tocar (também os de autoria desconhecida) e cada defeito que achar; só silencia um aviso que for falso, com o motivo.
5. **Leve é requisito, e se mede.** Todo item que muda o que a página baixa ou guarda na memória registra na seção do item em `docs/LEVE-REGISTRO.md`: o tamanho baixado (comprimido) e a memória com `tests/fixtures/canvas/triumph.mscz` aberta. O que não é preciso para a primeira tela é baixado depois (por exemplo, as fontes de música que a partitura não usa).
6. **Mudanças no código do MuseScore são patches** em `tools/leve/engine/patches/` (aplicados por `tools/leve/setup.sh`), pequenos e com o motivo. O código novo do motor fica em `tools/leve/engine/`. Tudo é GPL-3.0, como o resto.
7. **Um item por agente, um commit por item**, com os testes passando, só dos caminhos do item. Na nuvem, push do branch da sessão depois do commit. No computador do usuário, sem push. **Um push no `main` publica sozinho** (`docs/PUBLICAR.md`): trabalho inacabado ou sem os testes passando vai para um branch `wip/...`, nunca para o `main`. Não mexer em `landing/`, nem em `tools/engine-probe/`. O branch de trabalho é o `main` (decisão do usuário em 2026-12-16; antes, `paridade`).
8. **Orçamento por item**. Um item fecha quando o critério de "pronto" dele é atendido, não quando tudo ficou perfeito. O que sobrar vira item novo na fila, com os números medidos, e o agente segue. Três tentativas sem avanço no mesmo problema: BLOQUEADO, com o que foi tentado. Não ler arquivos grandes inteiros, não recompilar sem motivo (cada build do motor custa minutos), e não refazer o que um commit anterior já fez. Igualar um detalhe ao MuseScore além do que o item pede não é do item.
9. **Qual modelo faz o quê** (decisão do usuário em 2026-11-15). Cada item da fila traz **[Opus]** ou **[Fable]**. **[Opus]** (Opus 5.5, esforço high) é o padrão: trabalho bem especificado, que se confere por teste, medida ou captura. **[Fable]** (Fable 5.2) só para o que é crítico: onde um erro fica escondido e sai caro depois (código C++ novo do motor que decide se a música sai igual, a ligação com o motor de áudio, um desenho de base que todo o resto vai usar). Quem cria um item marca o modelo por esse critério; na dúvida, [Opus]. Um item [Opus] BLOQUEADO duas vezes sobe para [Fable] uma vez. **Desde 2026-11-20 o Fable não é usado** (decisão do usuário): o item [Fable] vai para o Opus 5.5 com esforço xhigh. A marca [Fable] continua dizendo que o item é crítico. **[Sonnet]** (Sonnet 5.5, esforço high; decisão do usuário em 2026-12-04, para gastar menos): trabalho bem definido, de pouca superfície e com prova pronta (auditorias, diálogos e telas em TypeScript), sem código novo do motor que decida se a música sai igual. Um item [Sonnet] BLOQUEADO volta como [Opus]. **Desde 2026-12-05** (decisão do usuário, para gastar o mínimo) todo agente roda no esforço medium: [Opus] e [Fable] com o Opus 5.5, [Sonnet] com o Sonnet 5.5. **Desde 2026-12-09**, os itens [Fable] e toda retentativa depois de BLOQUEADO rodam no esforço high.
10. **Escrever pouco e simples, e no lugar certo.** Este arquivo é lido inteiro por todo agente, então tem de continuar curto (menos de 25 KB). Ao terminar um item: tire o item da "Fila"; em `docs/LEVE-REGISTRO.md` acrescente o nome dele à lista "Feitos" e, no fim, uma seção do item com o que ficou pronto (duas ou três linhas), as medidas e as decisões tomadas; e em "Onde estamos" só corrija a linha que deixou de ser verdade. Itens novos entram na "Fila" em até três linhas. Medidas longas vão em `docs/EVIDENCE.md`, seção "9. The light version" (em inglês). Em português simples.

## Como preparar e testar

- **Preparar** (uma vez por máquina ou sessão nova, cerca de 35 minutos): `bash tools/leve/setup.sh`. Baixa o compilador (Emscripten 4.0.7), o MuseScore 4.7.6, o HarfBuzz e a zlib para `.cache/leve/` (fora do Git) e compila o motor e o motor de áudio. Rodar de novo é seguro e rápido.
- **Recompilar o motor** depois de mudar `tools/leve/engine/`: `bash tools/leve/setup.sh` de novo (só recompila o que mudou, e divide o motor em partes de novo). As ferramentas e a página usam as partes em `.cache/leve/engine/split/`.
- **Comparar dois motores**: `node tools/leve/compare-engines.mjs <pasta do motor de antes>` abre 2437 arquivos (os do MuseScore e os dos importadores; no Docker) nos dois e compara os comandos de desenho byte a byte.
- **Ver uma partitura desenhada**: `node tools/leve/render.mjs <arquivo.mscz> <pasta de saída> --png [--pages N]`: os comandos de desenho de cada página (`page-N.json`), uma imagem (`page-N.png`) e uma linha com tempos e memória.
- **A página (app leve)**: `npm run dev:leve` abre em http://localhost:5174. `npm run build:leve` gera `dist-leve/` (o app, o motor em `engine/` e os dados em `res/` com `res/manifest.json`), para qualquer servidor estático; `npm run preview:leve` a serve com Brotli em http://127.0.0.1:4174; `npm run iphone:leve`, em https para a rede local, e `#medir` no endereço mostra as medidas na tela (L7i); `npm run pages:leve`, como no Cloudflare Pages, e `npm run deploy:leve` publica lá (L8).
- **Menus do app**: `node tools/leve/menus.mjs` escreve `leve/src/menuData.ts` e `leve/src/actionData.ts` a partir do código do MuseScore em `.cache/leve/ms/` (menus, títulos, atalhos e a tradução em português) e `leve/src/locales/<código>.data.ts` (os textos do MuseScore nos outros idiomas); `--check` só confere se estão em dia. Sem o motor, `bash tools/leve/setup.sh source` baixa só esse código (também no Windows).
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

*O primeiro lançamento está no ar desde 2026-12-08: https://app.melodraft.com (L8; o mesmo projeto do Cloudflare Pages responde em https://notavia.pages.dev, que fica). A segunda versão, até o L14 (6d8eec2), foi publicada em 2026-12-15; a terceira, com o L15, em 2026-12-16. O repositório é público. **Desde 2026-12-17 um push no `main` testa e publica sozinho** (`docs/PUBLICAR.md`); à mão, `npm run deploy:leve`, com o `main` já enviado. A fila segue em "Depois do lançamento".*

### Depois do lançamento

Seguem no escopo (decisão de 2026-12-03); uma diferença que sobra vira item novo aqui. O detalhe de cada item até o L5r2 está em `docs/LEVE-REGISTRO.md`, seção "Depois do lançamento: o detalhe dos itens"; o dos L10a a L10t (as funções dos menus que faltavam, auditoria L9g2), na seção L9g2.


- [ ] **L18. O Vite com falha de segurança conhecida [Opus]**: 8.3.6 tem o aviso crítico GHSA-p4f5-76q4-ffq7 (servidor de desenvolvimento aberto na rede); ir para uma versão corrigida (8.4.4 ou mais), com `npm audit` limpo, `build:leve` e os testes iguais.
- [ ] **L19. Os cabeçalhos de segurança do app [Opus]**: pedido do usuário em 2026-12-17. CSP, `X-Frame-Options`, HSTS e `Permissions-Policy` no `_headers`, sem quebrar motor, plugins, MIDI, área de transferência, Analytics nem a passagem de `notavia.pages.dev` (por isso, sem COOP). Ver a L56 de `docs/LANDING.md`.
- [ ] **L20. O ícone novo, a caneta com a nota [Opus]** (decisão do usuário em 2026-12-17): o desenho de `landing/brand/melodraft-icon-pen.svg` no lugar do M de duas notas, em `leve/public/icon.svg` e no `i-logo` de `leve/index.html` (tinta `currentColor`, a cabeça da nota em `var(--sticker)`, a fenda e o furo vazados, o `viewBox` justo ao desenho). Gerar de novo `apple-touch-icon.png` (`node tools/leve/touch-icon.mjs`) e o clipe do fim do vídeo (`node tools/leve/video/make-clip.mjs` e a cópia do `setup.sh`). Exceção à regra 7: lê `landing/brand/`, sem mudar nada lá. *Conferir:* o ícone a 16, 32 e 180 px, a barra nos temas claro e escuro, o fim de um MP4 exportado, `npm test`, `npm run test:leve`. Depois vêm a L59 e a L60 de `docs/LANDING.md`.
- [ ] **L16b. A passagem do L16 no iPhone (com o usuário) [Opus]**: nos dois endereços de verdade, num iPhone: a passagem entre as abas, baixar e abrir o arquivo (também no app instalado), o ícone na Tela de Início e a faixa de cookies (registro, L16 e L17).

*Adiados pelo usuário em 2026-12-15: os itens abaixo ficam parados até ele pedir. Depois do L14 e da publicação, o orquestrador para. Um item novo de plugin (L10q) entra acima do L14; qualquer outro, abaixo desta linha.*

- [ ] **L14b. A primeira linha do painel Braille, sem o nome [Opus]**: o motor escreve "Welcome to MuseScore Studio!" em braille (`leve::brailleInit`, `levebraille.cpp`); trocar por "Welcome to Melodraft!" pede recompilar o motor (Docker, como no L4m; sem o Emscripten neste computador). Ao terminar, o orquestrador publica de novo.
- [ ] **L7q. O teste do Braille na tablatura que falha às vezes [Opus]**: `the Braille keys on a tablature, done again with one layout` volta com a pauta noutra largura (2116452, não 2268110) em 1 de cada 3 ou 4 vezes, já antes do L10q19; achar se é o motor ou o teste (registro, L10q19). No GitHub, `Navigation keys: the view keys, Shift+L…` também falhou uma vez e passou na segunda.
- [ ] **L10p. Contas, nuvem e publicar (com o usuário) [Opus]**: Salvar na nuvem, Publicar, Compartilhar, Converter arquivo, a área Publicar.
- [ ] **L10t. Ajuda e Sobre (com o usuário) [Sonnet]**: atualizações, diagnóstico, Sobre, acessibilidade, F1, configurações de fábrica e Aprender.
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
- [ ] **L4d2. A ordem das linhas das letras no `compare-engines` [Opus]**: de 3 a 6 arquivos com letras (de 3039) saem com as mesmas linhas em outra ordem, conforme o que o motor abriu antes (iguais num motor novo; registro, L10m3). Achar o que muda a ordem e torná-la fixa.

## Decisões tomadas

- 2026-11-15 (usuário): a versão leve tem de ter as mesmas funções do protótipo; mesmas funções com desenho próprio; primeira entrega é abrir, ver, tocar e exportar; o que pesa no protótipo são as quatro coisas (demora para abrir, memória, interface difícil de ajustar, caro de desenvolver); o trabalho roda sozinho, e o usuário só é chamado quando a decisão for dele.
- 2026-11-15 (usuário): economizar sem perder qualidade (regra 8); o modelo de cada item, na regra 9.
- 2026-11-16 (usuário): a direção visual do app é a B, "Trilho", a mais próxima da arrumação do MuseScore (as outras, A e C, em `.impeccable/mocks/leve/`).

- 2026-11-17 (usuário): o essencial é tudo o que o protótipo faz; nenhum item vai para depois do L8, que fecha a fila. A lista "Feitos" e as decisões técnicas de 2026-11-15 estão em `docs/LEVE-REGISTRO.md`, e valem.
- 2026-11-20 (usuário): contas opcionais: sem conta, o app segue como hoje; com conta, as partituras ficam na nuvem, em qualquer aparelho, e o convidado leva o que já fez; compartilhar por link, copiar, editar junto e página pública; no servidor próprio do usuário (perguntar os detalhes ao planejar, L10p). Anúncios de afiliados mais tarde, com aviso e opção de desligar (LGPD); o texto inteiro: registro, L9g2.
- 2026-11-17 (usuário): a interface é didática e se explica sozinha, sem mudar os nomes, os menus, os atalhos nem os fluxos do MuseScore (`PRODUCT.md`, "Light Version").
- 2026-12-01 (usuário): os acabamentos seguem até o pixel: toda diferença que sobra vira item novo.
- 2026-12-03 (usuário): lançar o mais rápido possível. O primeiro lançamento é abrir, ver, tocar e exportar, e escrever notas (o L9 planeja); depois vêm a medição no celular (L7h, L5u) e o L8. Os acabamentos e o MIDI (L5r2) vão para "Depois do lançamento", sem sair do escopo. Troca a ordem de 2026-11-17 e de 2026-12-01.
- 2026-12-08 (usuário, L8): o primeiro lançamento é publicado no Cloudflare Pages, com a conta do usuário (ele faz o login).
- 2026-12-08 (usuário): o usuário só tem iPhone. A medição em aparelho de verdade (L7h, L5u) é no iPhone, com os números mostrados pela própria página (L7i), e não num Android pelo USB.
- 2026-12-08 (usuário): os atalhos que o navegador toma (Ctrl+N e outros) ganham uma versão com Alt, mostrada no menu, e o Ctrl continua valendo (L12). Publicar até o L10c antes de anunciar aos usuários; depois, o usuário decide os próximos passos.
- 2026-12-08 (usuário): as Paletas (L10g), as Propriedades (L10h) e o que se liga a elas (L10j, L10d, L10f) vêm primeiro na fila.
- 2026-12-10 (usuário): o nome MuseScore não aparece no app, fora a frase de que ele foi feito em cima do MuseScore (L14). Vale para todo texto novo. Desde 2026-12-11, saem também as telas que só falam dele (Sobre, partes da Ajuda e do Aprender): não construí-las; a lista, com o usuário.
- 2026-12-12 (usuário): a ordem da fila é: as funções; depois os itens "(com o usuário)" (L10p, L10t) e o L14; por último, só os acabamentos (L2k, L4t, L4w, L4z, L2h, L9b2, L9c2).
- 2026-12-15 (usuário): a ordem agora é: os itens de plugins (L10q), o L14 e publicar uma versão nova. O L7q, o L10p, o L10t e os acabamentos ficam adiados, sem sair do escopo. Troca a ordem de 2026-12-12.
- 2026-12-15 (usuário): nada de `source.html` por enquanto; o código-fonte será o link do repositório no GitHub, https://github.com/maxueljunior/MelodraftScore (L15, feito em 2026-12-16; o usuário trocou o nome do repositório no mesmo dia, e o endereço antigo leva ao novo).
- 2026-12-16 (usuário): o nome é Melodraft e o ícone, o M de duas notas (L47 de `docs/LANDING.md`, feito; o ícone foi trocado em 2026-12-17, abaixo). **Os nomes internos que guardam dados continuam `notavia-…`** (bancos, `localStorage`, cache dos sons, área de transferência, janelas de arquivo), assim como o projeto `notavia` do Cloudflare Pages: mudá-los apagaria o que as pessoas guardaram. `tests/unit/leveBrand.test.ts` falha se um deles mudar ou se o nome antigo voltar a um texto.
- 2026-12-16 (usuário): a pesquisa da marca Melodraft (INPI, USPTO, WIPO, TMview) ainda não foi feita; seguir assim mesmo, e o risco é dele. Fazer agora L16, L17 e L14b, nessa ordem (o L14b sai dos adiados).
- 2026-12-17 (usuário): o ícone passa a ser a caneta com a nota ("v2"): uma caneta-tinteiro cujo corpo é a haste de uma colcheia, com a bandeirola no alto, escrevendo uma cabeça de nota tangerina. Referência: `landing/brand/melodraft-icon-pen.svg`. A troca é o L20, aqui, e depois a L59 e a L60 de `docs/LANDING.md`, que regravam o vídeo da landing.
- 2026-12-17 (usuário): o L18 e o L19 (segurança) vêm antes do L16b; o teste no iPhone, feito depois deles, confere também os cabeçalhos novos.

As decisões que cada item tomou estão em `docs/LEVE-REGISTRO.md`, por item, e decisões antigas do usuário, de itens já feitos, nas seções "Decisões do usuário movidas de `docs/LEVE.md`". Elas valem: antes de mudar algo que um item anterior fez, procure lá (Grep pelo assunto).

## Onde estamos

Resumo do que existe hoje; o histórico e as medidas de cada item estão em `docs/LEVE-REGISTRO.md`.

- **O motor** (`tools/leve/engine/`, 2,03 MB com Brotli; cada importador, exportador, o de tocar e o de editar numa parte baixada só quando usada) abre os arquivos do MuseScore (também das versões 1 e 2 e a pasta `.mscx`), MusicXML, Guitar Pro e Power Tab, MEI, TablEdit, MIDI, Band-in-a-Box, MuseData, Bagpipe Music Writer, Capella, Overture e MNX, e devolve os comandos de desenho. Grava `.mscz`, a pasta `.mscx`, MusicXML, MIDI, MEI, MNX, LRC, Braille, PDF, PNG, SVG, WAV, MP3, OGG, FLAC, AAC e o vídeo MP4. Toca pelo motor de áudio do protótipo, com o mixer, e o que se escreve toca na hora (L9j). Edita as partes (L7a) e as notas, pelo painel Braille (L3f2) e pelas ações do MuseScore (`leve_action`, L9a, L9d a L9h), com Desfazer e Refazer (L7c). Guarda abertas as partituras das abas (até 4 e 128 MB; L7e a L7p).
- **O app** (`leve/`) tem a casca da direção B: início com recentes; Arquivo > Novo, também de modelo (L10a, L10a2); Abrir, Salvar, Salvar como, uma cópia, a seleção, Exportar, Imprimir, Propriedades do projeto e Sair (L10o); Adicionar > Compassos, Quadros, Linhas, Texto, cifras, baixo cifrado e letras (L10b, L10d, L10f, L10c a L10c5, L10e, L10e2), com o modo de editar texto, a barra de texto e os Caracteres especiais; os popups da partitura (L10c5, L10i8, L10i10 a L10i12); as Paletas, a Paleta principal e as ações das células (L10g a L10g11); Propriedades (F8, L10h a L10h6); Formatar > Estilo e o resto do Formatar (L10j a L10j3, L10k); Ferramentas (L10l); Visualizar, as visões e o zoom (L10m a L10m6, L13), Configuração de reprodução e Áreas de trabalho, com o seletor da barra de status (L10s); Navegador e Linha do tempo (L10n a L10n3); o guia (L11); os oito menus (216 itens; 149 funcionam); os plugins de fábrica e as janelas deles (L10q a L10q3, L10q5 a L10q7), os do usuário, instalados de arquivo, pasta ou `.mext` (L10q4), e a janela deles feita do QML, com listas (cabeçalho, seções, destaque e o ListModel que o script e os delegados mudam, com os tipos dos papéis e listas dentro dos itens), imagens, Canvas (com figuras, pixels e `toDataURL`) e as janelas de arquivo (L10q8 a L10q13), e as datas, os números e o `Qt.locale` como os do Qt, escritos e lidos no idioma (L10q14 a L10q16, L10q18), com as propriedades guardadas pelo tipo entre execuções (L10q17) e as ligações e os delegados que mudam durante o script, com as funções e os elementos guardados até a janela fechar (L10q19, L10q20); Editar > Preferências (as 15 páginas; L10r, L10r2, L10r3, L10r5: salvamento automático e temas Claro, Escuro e alto contraste (com as cores da interface), destaque, papel, fundo e texto do app); as partes em abas; tocar, com o Mixer inteiro; a seleção (L5j a L5j3); a entrada de notas por barra, teclas, clique, toque, MIDI e Teclado de piano (L5r2 a L5r4, L9k, L9k2), com tablatura, Percussão e as alças (L9c a L9i, L9r a L9r23); Editar, Encontrar, Histórico, Filtro de seleção e o menu de contexto (L9g, L10i2 a L10i6); Braille (L3f a L3f4); Layout e Instrumentos (L5l a L5l9); sete idiomas; computador, tablet e celular; instalável como app; no endereço antigo, o aviso que leva as partituras para o novo (L16); em `app.melodraft.com`, o Google Analytics só depois do Aceitar, com uma resposta só para a landing e o app (L17).
- **Igual ao MuseScore real:** os importadores abrem como o app (MIDI 101 de 101, Overture 154 de 154, MNX 74 de 74, Capella 27 de 32 e os outros) e as opções de importação também; o MusicXML e o MIDI exportados saem iguais aos do app, o SVG em 2269 de 2300 linhas, o áudio a -106 dB e o vídeo com os quadros dele.
- **Peso, com `triumph.mscz`:** a página baixa 3,69 MB com Brotli (com a fonte dos ícones cortada aos que a tela mostra, 5 KB, L10m3), mostra a página 1 em 0,7 s e usa de 151 a 173 MB; tocar baixa mais 10,5 MB e leva a uns 320 MB, que voltam a uns 140 MB um minuto depois. O protótipo baixa 21,7 MB só de motor e usa de 390 a 560 MB.
- **Rede lenta (Fast 4G):** motor em 3,6 s; `triumph` desenhada 3,1 s depois; o primeiro som em 12 s.
- **No iPhone (L7h):** 6 abas e o motor com até 157 MB, sem recarregar; os limites seguem 4 partituras e 128 MB em todo aparelho. **Não medido:** cache.
