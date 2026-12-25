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
7. **Um item por agente, um commit por item**, com os testes passando, só dos caminhos do item. Na nuvem, push do branch da sessão depois do commit. No computador do usuário, sem push. **Um push no `main` publica sozinho** (`docs/PUBLICAR.md`): trabalho inacabado ou sem os testes passando vai para um branch `wip/...`, nunca para o `main`. Antes de todo push que mude o app, `npm run test:linux` passa (L21). Não mexer em `landing/`, nem em `tools/engine-probe/`. O branch de trabalho é o `main` (decisão do usuário em 2026-12-16; antes, `paridade`).
8. **Orçamento por item**. Um item fecha quando o critério de "pronto" dele é atendido, não quando tudo ficou perfeito. O que sobrar vira item novo na fila, com os números medidos, e o agente segue. Três tentativas sem avanço no mesmo problema: BLOQUEADO, com o que foi tentado. Não ler arquivos grandes inteiros, não recompilar sem motivo (cada build do motor custa minutos), e não refazer o que um commit anterior já fez. Igualar um detalhe ao MuseScore além do que o item pede não é do item.
9. **Qual modelo faz o quê** (decisões do usuário de 2026-11-15 a 2026-12-23; o histórico: registro, L23o6). Cada item da fila traz a marca. **[Opus]** é o padrão: trabalho bem especificado, que se confere por teste, medida ou captura. **[Fable]** é o crítico: onde um erro fica escondido e sai caro depois (código C++ novo do motor que decide se a música sai igual, a ligação com o motor de áudio, um desenho de base que todo o resto vai usar). **[Sonnet]** é o bem definido, de pouca superfície e com prova pronta (auditorias, diálogos e telas em TypeScript). Quem cria um item marca por esse critério; na dúvida, [Opus]. **O que roda:** [Opus] e [Fable] no Opus 5.5 (o Fable não é usado), [Sonnet] no Sonnet 5.5, no esforço que a marca diz (`[Opus, high]`) ou, sem ele, no medium; no high, os [Fable]; toda retentativa depois de BLOQUEADO, um nível acima (até o max). Um item [Sonnet] BLOQUEADO volta como [Opus]; um [Opus] BLOQUEADO duas vezes sobe para [Fable] uma vez.
10. **Escrever pouco e simples, e no lugar certo.** Este arquivo é lido inteiro por todo agente, então tem de continuar curto (menos de 25 KB). Ao terminar um item: tire o item da "Fila"; em `docs/LEVE-REGISTRO.md` acrescente o nome dele à lista "Feitos" e, no fim, uma seção do item com o que ficou pronto (duas ou três linhas), as medidas e as decisões tomadas; e em "Onde estamos" só corrija a linha que deixou de ser verdade. Itens novos entram na "Fila" em até três linhas. Medidas longas vão em `docs/EVIDENCE.md`, seção "9. The light version" (em inglês). Português simples.

## Como preparar e testar

- **Preparar** (uma vez por máquina ou sessão nova, cerca de 35 minutos): `bash tools/leve/setup.sh`. Baixa o compilador (Emscripten 4.0.7), o MuseScore 4.7.6, o HarfBuzz e a zlib para `.cache/leve/` (fora do Git) e compila o motor e o motor de áudio. Rodar de novo é rápido.
- **Recompilar o motor** depois de mudar `tools/leve/engine/`: `bash tools/leve/setup.sh` de novo (só recompila o que mudou, e divide o motor em partes de novo). As ferramentas e a página usam as partes em `.cache/leve/engine/split/`.
- **Comparar dois motores**: `node tools/leve/compare-engines.mjs <pasta do motor de antes>` abre 2437 arquivos (os do MuseScore e os dos importadores; no Docker) nos dois e compara os comandos de desenho byte a byte.
- **Ver uma partitura desenhada**: `node tools/leve/render.mjs <arquivo.mscz> <pasta de saída> --png [--pages N]`: os comandos de desenho de cada página (`page-N.json`), uma imagem (`page-N.png`) e uma linha com tempos e memória.
- **A página (app leve)**: `npm run dev:leve` abre em http://localhost:5174. `npm run build:leve` gera `dist-leve/` (o app em `assets/`; o motor, os dados e o resto em `v/<código do conteúdo>/`, L29), para qualquer servidor estático; `npm run preview:leve` a serve com Brotli em http://127.0.0.1:4174; `npm run iphone:leve`, em https para a rede local, e `#medir` no endereço mostra as medidas na tela (L7i); `npm run pages:leve`, como no Cloudflare Pages (todos com os cabeçalhos de `leve/public/_headers`; o que a CSP de lá bloquear também falha nos testes, L19), e `npm run deploy:leve` publica lá (L8).
- **Menus do app**: `node tools/leve/menus.mjs` escreve `leve/src/menuData.ts` e `leve/src/actionData.ts` a partir do código do MuseScore em `.cache/leve/ms/` (menus, títulos, atalhos e a tradução em português) e `leve/src/locales/<código>.data.ts` (os textos do MuseScore nos outros idiomas); `--check` só confere se estão em dia. Sem o motor, `bash tools/leve/setup.sh source` baixa só esse código (também no Windows).
- **Medir a página**: `node tools/leve/measure-app.mjs [partitura.mscz ...]` (depois do `build:leve`): o que a página baixa com Brotli (`--no-brotli`, `--fast4g` para rede lenta), o tempo e a memória com a partitura aberta; `--play` mede depois de Tocar; `--breakdown`, para onde vai a memória. A memória de um usuário é a do `measure-release.mjs` (L5w).
- **Conferir o que toca, sem som**: `node tools/leve/check-playback.mjs` (as notas enviadas ao motor de áudio contra o MIDI do app real, e os perfis de articulação contra os arquivos); `check-sound.mjs`: o som da fonte cortada por instrumento contra a inteira, amostra por amostra. Com `#log` no fim do endereço, os registros dos dois motores vão para o console.
- **Testes**: `npm test` (lógica) e `npm run test:e2e` (navegador). Só a versão leve: `npm run test:leve` (`tests/e2e/leve*.spec.ts`, que servem `dist-leve/` sozinhos). Como no GitHub, no Linux: `npm run test:linux` (uns 50 min).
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
DECISÕES: <as decisões tomadas sozinho, ou "nenhuma">
PROBLEMA: <só se BLOQUEADO ou PRECISA_DO_USUARIO: o que travou, as opções e a recomendação>
```

## Fila

O **primeiro lançamento** (decisão do usuário em 2026-12-03) é **abrir, ver, tocar e exportar, e escrever notas**; os acabamentos ficam em "Depois do lançamento". Item grande demais: o agente faz a primeira parte e divide o resto em itens novos logo abaixo.

**Feitos:** em `docs/LEVE-REGISTRO.md`.

*No ar desde 2026-12-08: https://app.melodraft.com (L8; também https://notavia.pages.dev). O repositório é público. **Desde 2026-12-17 um push no `main` testa e publica sozinho** (`docs/PUBLICAR.md`); à mão, `npm run deploy:leve`, com o `main` já enviado.*

### Depois do lançamento

Seguem no escopo; uma diferença que sobra vira item novo aqui. O detalhe: registro, "Depois do lançamento: o detalhe dos itens" e, dos L10a a L10t, a seção L9g2.

*L23. Converter arquivo para partitura: prioridade do usuário (2026-12-20). Detalhe: registro, "Análise: Converter arquivo" e "Pedido do usuário: as melhorias do Converter arquivo".*

- [ ] **L40b. O GAME na Voz [Opus, high]**: ganhou do Basic Pitch em todos os conjuntos (65,7% contra 49,3%); os pesos são "não comerciais", e o usuário autorizou usar (2026-12-24). Como pôr: registro, L40.
- [ ] **L41. Um programa melhor para os outros instrumentos [Opus, xhigh, ultracode]**: YourMT3+ e MIROS contra o MT3 (registro, "L40 e L41").
- [ ] **L34. O ritmo do áudio [Opus, xhigh]**: tudo vai para a colcheia; escolher a grade por música, testar o Beat This e medir o ritmo do piano (registro, "L30 a L35", "L40 e L41" e L40: na voz, com todas as notas certas, só 38% caem no compasso certo).
- [ ] **L23k5. O que falta do compasso do áudio [Opus, xhigh, ultracode]**: o 2/4 (sai 4/4), o 9/8, o 6/8 contra o 12/8 e a anacruse; provar com `l23k4_meter.py` nos dois conjuntos e nos demos (registro, L23k4).
- [ ] **L23w2. A pauta apagada como repetida [Opus, high]**: o homr às vezes tira uma pauta boa: sobram 14% das notas (registro, L23w e L32).
- [ ] **L32b. Pautas escondidas que viram uma parte só [Opus, high]**: se a clave não diz qual pauta falta no sistema, tudo toca em fila (registro, L32).
- [ ] **L23o4. O que ainda faz uma foto sair muito errada [Opus, xhigh, ultracode]**: a tremida, a sem claves, a torta de 7 a 12 graus e o aviso, que pega 24 das 63 ruins (registro, L23o3 e L36).
- [ ] **L23o7. A barra final lida como repetição, de longe [Opus, high]**: 3 de 10 pautas da foto das escalas (e 2 sem barra); e a foto que corta o fim da pauta perde a última nota sem dizer (registro, L23o6 e L31).
- [ ] **L23o2. Os erros em série do homr [Opus, xhigh]**: uma clave errada ou um acorde repetido saem com confiança alta (registro, L23o); avisar. O copista aponta 51 de 54 compassos errados no PDF limpo e na tela (L31): depois do L35.
- [ ] **L23m4. O título em duas linhas [Sonnet]**: só a primeira sai (registro, L23m2).
- [ ] **L23x2. Os nomes que faltam [Opus]**: "B♭ Trumpet" e um nome só para duas pautas (registro, L23x).
- [ ] **L23y. A letra da música na foto e no PDF [Opus, xhigh, ultracode]**: o homr só lê as notas; cada sílaba na nota certa.
- [ ] **L23n2. A marca do compasso no original [Opus, high]**: 18 das 26 divisões do piano longe da barra (registro, L23o).
- [ ] **L35. A dinâmica e as articulações do PDF limpo [Opus, xhigh]**: o copista ao lado do homr (dinâmica, 115 de 128 contra 76; registro, L31) ou o Audiveris, que já está no serviço.
- [ ] **L29b. A troca de versão no iPhone (com o usuário) [Sonnet]**: em três publicações, nada faltou em 1045 aberturas, e o aviso a quem está com a versão velha foi visto no site (L39d). A recuperação sozinha só se viu nos testes.

*Adiados pelo usuário em 2026-12-15: os itens abaixo ficam parados até ele pedir. Depois do L14 e da publicação, o orquestrador para. Um item novo de plugin (L10q) entra acima do L14; qualquer outro, abaixo desta linha.*

- [ ] **L16b. A passagem do L16 no iPhone (com o usuário) [Opus]**: nos dois endereços de verdade, num iPhone (o que conferir: registro, L16, L17 e L19).
- [ ] **L14b. A primeira linha do painel Braille, sem o nome [Opus]**: trocar pede recompilar o motor (registro, L23o6). Ao terminar, o orquestrador publica de novo.
- [ ] **L7q. O teste do Braille na tablatura que falha às vezes [Opus]**: 1 em cada 3 ou 4; o motor ou o teste? (registro, L10q19, L21, L23o6, L23p e L39d, com mais quatro que falham às vezes).
- [ ] **L10p. Contas, nuvem e publicar (com o usuário) [Opus]**: Salvar na nuvem, Publicar, Compartilhar, a área Publicar (Converter arquivo: L23).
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
- [ ] **L9b2. Menos páginas redesenhadas pelas linhas entre páginas [Opus]**: o L9b lista páginas das outras partes de toda linha de uma página refeita.
- [ ] **L9c2. Uma nota mais rápida no navegador [Opus]**: da tecla ao desenho, mediana 63 ms (12,5 até o worker).
- [ ] **L4d2. A ordem das linhas das letras no `compare-engines` [Opus]**: muda conforme o que o motor abriu antes; torná-la fixa (registro, L10m3 e L23o6).
- [ ] **L5y. O tempo do Play depois de um Export de áudio [Opus]** (registro, "Detalhe dos itens L5y e L5z" e L23o6): igualar ao app de mesa.
- [ ] **L5z. O ponto do aviso de idioma em japonês e chinês [Sonnet]**: "。" sem espaço (registro, as mesmas seções).
- [ ] **L37b. "Abrir com" e Compartilhar do Android para o app instalado [Opus]**: o manifest não tem `file_handlers` nem `share_target` (registro, L37).
- [ ] **L25. A barra de ferramentas embaixo, como preferência [Opus]** (registro, L24): uma opção nas Preferências; por padrão, como está.
- [ ] **L26. Escrever com a voz (com o usuário) [Opus]**: só no branch `claude/inspiring-goodall-lf4lhk`; nada dele vai para a `main` sem o usuário pedir. Pronta a faixa de voz (`leve/src/voice/`), em português e inglês: fala livre, e a nota aparece enquanto a pessoa fala.
  - **L26h (2026-12-25), pedido do usuário depois de um teste em que a voz pareceu lenta e robotizada**: quem ouve é uma IA aberta no servidor dele (`docs/VOZ-SERVIDOR.md`: como atualizar, desligar e apagar). As regras de `free.ts` dizem a nota, a figura e o número; um modelo pequeno, também no servidor, diz qual é o pedido (`intent.ts`). Nada é baixado, e quem não abre a faixa não manda nada. A faixa diz se está ouvindo, escrevendo ou em dúvida, e o que não conseguiu fazer.
  - **Números** (`tools/leve/voz/RESULTADO-FALA-LIVRE.md`): em frases nunca vistas, com som, 64% a 87% dos pedidos certos em português e 84% a 85% em inglês, **abaixo da meta de 90%**; com o texto certo, 92% e 90%. Falta medir com gente de verdade: valem mais as frases exatas de quem testou do que outra rodada com vozes sintéticas.
  - **Onde a frase começa, acaba e de quem é, quem decide é o navegador** (`phrases.ts`), e a prova dos números acima não passa por ali. Mudou algo nele, meça com `tools/leve/voz/cortes.mjs` e com gravações de volume que varia: com vozes parelhas tudo parece certo.
  - **Link de teste para outras pessoas (pedido do usuário em 2026-12-24)**: https://voz.notavia.pages.dev, uma prévia no Cloudflare Pages que não mexe em app.melodraft.com. O usuário quer publicá-la **à mão, só quando pedir**, sem nada automático. **Nunca com `npm run deploy:leve`, que é a produção.**
    - De um computador com o `wrangler login` feito: `bash tools/leve/setup.sh` (a voz mudou o motor), `node tools/leve/homr-files.mjs` e `npm run build:leve && node tools/leve/check-pages-limits.mjs dist-leve && node tools/exposed/check.mjs dist-leve && npx wrangler pages deploy dist-leve --project-name=notavia --branch=voz --commit-dirty=true`. O `--branch=voz` é o que faz dela uma prévia.
    - De uma sessão na nuvem, pelo conector do Cloudflare (como foi feita em 2026-12-24 e 25): `execute` dá o código temporário de envio (`GET /accounts/<conta>/pages/projects/notavia/upload-token`, 30 minutos); com ele em `CF_PAGES_UPLOAD_JWT` e em `CLOUDFLARE_API_TOKEN`, `npx wrangler pages project upload dist-leve --output-manifest-path <arquivo>` envia os arquivos (precisa alcançar `api.cloudflare.com`), sem publicar; e `execute` cria a prévia (`POST …/pages/projects/notavia/deployments`, multipart: `manifest`, `branch=voz` e o arquivo `_headers`). **Sem `branch` vai para a produção.** A lista de mais de mil arquivos não precisa ser colada: `GET …/deployments/<id>` devolve em `files` a da produção, e só se mandam as diferenças, conferidas por um resumo. `/homr/homr.zip` e `/homr/files.json` ficam com o código dos de produção: compactados aqui, saem com outros bytes. Os caminhos `/home/user/` de dentro dos `.wasm` compilados na nuvem saem antes (`/src/build/`, do mesmo tamanho), e o `.cache/leve/video/`, se faltar, vem de app.melodraft.com.
    - O link não aparece em buscas, mas **quem o tem abre**. Para só deixar entrar quem o usuário escolher, por e-mail: no painel do Cloudflare, o projeto `notavia` > Settings > General > Enable access policy.
    - Dizer a quem testa: Chrome ou Edge no computador, com o microfone permitido; o som da fala vai para o nosso servidor e não é guardado. Firefox, Safari e celular de verdade ainda não foram testados, e o Converter arquivo só funciona ali para o que converte no próprio computador (o serviço não aceita esse endereço).
  - **Antes de ir para a `main`**: decidir onde mora o modelo pequeno (19 MB em `tools/leve/voz/servico/intent`, que o servidor baixa deste branch por commit: apagar o branch impede uma instalação nova); trocar em `compose.yml` o commit para um da `main`; e conferir a política de privacidade do site, que ainda não fala da voz.

## Decisões tomadas

- 2026-12-10 (usuário): o nome MuseScore não aparece no app, fora a frase de que ele foi feito em cima do MuseScore (L14). Vale para todo texto novo. Desde 2026-12-11, saem também as telas que só falam dele (Sobre, partes da Ajuda e do Aprender): não construí-las; a lista, com o usuário.

As decisões de cada item estão em `docs/LEVE-REGISTRO.md`, e as antigas do usuário, lá, em "Decisões do usuário movidas de `docs/LEVE.md`". Elas valem: antes de mudar o que um item anterior fez, procure lá (Grep pelo assunto).
- 2026-12-23 (usuário): o acerto do Converter tem de ser o maior possível. Cada item que mexe na leitura mede antes e depois nos conjuntos que já existem, e não entra se piorar algum. A ordem é a da fila, e o esforço, o da marca. **Ultracode**: workflow com até 4 agentes juntos, um item por vez, só um escreve na pasta, e um comando pesado por vez (15 GB de memória). Depois do L35, o orquestrador para.
- 2026-12-24 (usuário): o apoio por Pix (L38, L39 e a L67 da landing) e a publicação dele (L39c, feita) antes de tudo; depois, o Ko-fi (L68 da landing e L39b), publicado junto com o L38c (L39d, feita); depois, o áudio (o mais perto de 95% que der); depois, a foto e o PDF.
- 2026-12-23 (usuário): os arquivos do "Ruim" não treinam nenhuma IA.
- 2026-12-24 (usuário): para comparar programas de áudio (L40, L41 e L34), valem também músicas difíceis, num conjunto à parte, com número próprio e gabarito confiável, escolhidas antes de ver os resultados; "não entra se piorar algum" vale nele também.

## Onde estamos

O que existe hoje; o histórico e as medidas, no registro.

- **O motor** (`tools/leve/engine/`, 2,03 MB com Brotli; cada importador, exportador, o de tocar e o de editar numa parte baixada só quando usada) abre os arquivos do MuseScore (também das versões 1 e 2 e a pasta `.mscx`), MusicXML, Guitar Pro e Power Tab, MEI, TablEdit, MIDI, Band-in-a-Box, MuseData, Bagpipe Music Writer, Capella, Overture e MNX, e devolve os comandos de desenho. Grava `.mscz`, a pasta `.mscx`, MusicXML, MIDI, MEI, MNX, LRC, Braille, PDF, PNG, SVG, WAV, MP3, OGG, FLAC, AAC e o vídeo MP4. Toca pelo motor de áudio do protótipo, com o mixer, e o que se escreve toca na hora (L9j). Edita as partes (L7a) e as notas, pelo painel Braille (L3f2) e pelas ações do MuseScore (`leve_action`, L9a, L9d a L9h), com Desfazer e Refazer (L7c). Guarda abertas as partituras das abas (até 4 e 128 MB; L7e a L7p).
- **O app** (`leve/`) tem a casca da direção B: início com recentes e o apoio, por Pix em português ou pelo Ko-fi nos outros idiomas (L39, L39b); Arquivo > Novo, também de modelo (L10a, L10a2); Abrir, Salvar, Salvar como, uma cópia, a seleção, Exportar, Imprimir, Propriedades do projeto e Sair (L10o); Converter arquivo, pelo serviço em `convert.melodraft.com` (6 fotos ao mesmo tempo, limites por aparelho; `docs/CONVERSOR.md`) ou, no Chrome e no Edge do computador, quando a fila demoraria mais ou o serviço recusa, pelo homr no navegador (L23a4), com a partitura numa aba nova (L23c), o áudio que não é piano pelo MT3 do serviço, com uma pauta por instrumento (L23h2) e as notas na batida e no compasso do áudio (L23k, L23k3, L23k4), e a voz solo pelo Basic Pitch do serviço (L23k2) e o som de uma aba gravado no Chrome e no Edge do computador (L23f) e o "Ruim" por escrito, guardado no serviço (L23g), com o arquivo se a pessoa marcar (L30), com uma faixa no Início (L23i), a foto deitada, de ponta-cabeça, torta ou curvada endireitada (L23m, L23m3, L23o3, L36), a escura ou com sombra clareada (L36), sem as pautas do verso que o papel deixa ver (L23o5), nem as notas de rodapé e os exemplos com música (L23o6), cada sistema separado do seguinte (L32), a foto de uma tela limpa e o aviso da página mal lida, que pede outra foto (L23w, L23o3), dicas na hora da foto, o título, o compositor, os nomes das partes (L23m2, L23x) e o andamento, ou o aviso para escolhê-lo (L33), a pauta ajustada para caber o sistema do original (L23x) e a foto ou o PDF ao lado da partitura, com o compasso ligado nos dois (L23n), um anel nas notas menos certas (L23o), várias páginas fotografadas no celular (L23r), e o selo "Beta" na janela e na faixa do Converter (L26), com a tira que acompanha a conversão de janela fechada (L27b); Adicionar > Compassos, Quadros, Linhas, Texto, cifras, baixo cifrado e letras (L10b, L10d, L10f, L10c a L10c5, L10e, L10e2), com o modo de editar texto, a barra de texto e os Caracteres especiais; os popups da partitura (L10c5, L10i8, L10i10 a L10i12); as Paletas, a Paleta principal e as ações das células (L10g a L10g11); Propriedades (F8, L10h a L10h6); Formatar > Estilo e o resto do Formatar (L10j a L10j3, L10k); Ferramentas (L10l); Visualizar, as visões e o zoom (L10m a L10m6, L13), Configuração de reprodução e Áreas de trabalho, com o seletor da barra de status (L10s); Navegador e Linha do tempo (L10n a L10n3); o guia (L11); os oito menus (216 itens; 150 funcionam); os plugins de fábrica e os do usuário (de arquivo, pasta ou `.mext`), com as janelas feitas do QML (L10q a L10q20); Editar > Preferências (as 15 páginas; L10r, L10r2, L10r3, L10r5: salvamento automático, temas e aparência); as partes em abas; tocar, com o Mixer inteiro; a seleção (L5j a L5j3); a entrada de notas por barra, teclas, clique, toque, MIDI e Teclado de piano (L5r2 a L5r4, L9k, L9k2), com tablatura, Percussão e as alças (L9c a L9i, L9r a L9r23); Editar, Encontrar, Histórico, Filtro de seleção e o menu de contexto (L9g, L10i2 a L10i6); Braille (L3f a L3f4); Layout e Instrumentos (L5l a L5l9); sete idiomas; computador, tablet e celular; instalável como app; no endereço antigo, o aviso que leva as partituras para o novo (L16); em `app.melodraft.com`, o Google Analytics só depois do Aceitar (L17), com os eventos anônimos do app (L22, L28b); no serviço, só totais por dia (`totais.mjs`), com as recusas que o app decide sozinho à parte (L38c).
- **Igual ao MuseScore real:** os importadores abrem como o app (MIDI 101 de 101, Overture 154 de 154, MNX 74 de 74, Capella 27 de 32 e os outros) e as opções de importação também; o MusicXML e o MIDI exportados saem iguais aos do app, o SVG em 2269 de 2300 linhas, o áudio a -106 dB e o vídeo com os quadros dele.
- **Peso, com `triumph.mscz`:** a página baixa 3,77 MB com Brotli, mostra a página 1 em 0,7 s e usa de 154 a 183 MB; tocar baixa mais 10,5 MB e leva a uns 320 MB, que voltam a uns 140 MB um minuto depois. O protótipo: 21,7 MB só de motor e até 560 MB.
- **Rede lenta (Fast 4G):** motor em 3,6 s; `triumph` desenhada 3,1 s depois; o primeiro som em 12 s.
- **Versão nova no ar, ou rede que falha (L29):** a página que abre sem um arquivo tenta de novo por 3 minutos, e quem já estava com o app aberto é avisado para recarregar. Um download novo no código usa `fetchAgain.ts`; um `import()` da página já tenta de novo sozinho (`pieces.ts`).
- **No iPhone (L7h):** 6 abas e o motor com até 157 MB, sem recarregar; os limites seguem 4 partituras e 128 MB em todo aparelho. **Não medido:** cache.
