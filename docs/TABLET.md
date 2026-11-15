# Plano: o Notavia no tablet (diálogos, acessibilidade e o que sobrou)

Pedido do usuário em 2026-11-14, depois da arrumação da tela no tablet (commit `3478126`). **Roda sozinho com `/tablet`**: um agente auditor (skill impeccable) acha o que falta e põe na fila, agentes executores fazem um lote de cada vez, e o ciclo se repete até uma auditoria não achar mais nada. O usuário não quer intervir: os agentes decidem sozinhos (regra 3).

## Regras

1. **Só em tela de toque.** No computador com mouse nada muda. Todo lote termina com uma captura do desktop (1600×1000, sem `DEVICE`) comparada com a de antes.
2. **No tablet, os diálogos podem ficar diferentes do MuseScore** (decisão do usuário em 2026-11-14: "não necessariamente precisa ficar igual"). As funções continuam as mesmas; muda a forma, para caber e ser fácil de usar com o dedo.
3. **Decidir sem perguntar** (decisão do usuário em 2026-11-14: "eu não fazer nada"). Numa escolha de desenho, o agente segue a recomendação da skill impeccable e os padrões já usados no app, escreve a decisão e o motivo em "Decisões tomadas" abaixo, e segue. Só para (BLOQUEADO) diante do que não pode decidir: senha ou conta, apagar trabalho do usuário, ou algo que mudaria o computador com mouse.
4. **Skill impeccable** (`.claude/skills/impeccable/SKILL.md`): `audit` para medir, `adapt`/`polish`/`clarify` para corrigir. Antes de editar interface, ler `.claude/skills/impeccable/reference/craft-floor.md`. É tela de uso (modo Operate): clareza e padrões conhecidos.
5. **Um build por lote.** O executor escreve todas as mudanças do lote, compila uma vez e testa tudo junto. Se o teste mostrar defeito, corrige e compila de novo (no máximo três builds por lote; passou disso, BLOQUEADO).
6. **Publicar ao fim de cada lote:** build completo (sem `SOURCE_FULL=0` nem `PRECOMPRESS=0`), commit, e `node tools/engine-probe/deploy-coolify.mjs 4.7.6-<commit curto>`. Passe a tag: os arquivos de `landing/` de outra sessão deixam a árvore "dirty".
7. **Não mexer em `landing/`** (outra sessão, `docs/LANDING.md`) e só fazer commit dos caminhos do lote.
8. **Documentar**: cada lote ganha uma seção em `docs/EVIDENCE.md` (seção 8, em inglês, como as outras) e uma linha em "Estado" de `docs/PARIDADE.md` (em português simples).

## Como compilar e testar (o que funcionou em 2026-11-14)

- Build: `MEM_LIMIT=4g MEM_SWAP_LIMIT=6g JOBS=2 bash tools/engine-probe/rebuild.sh <nome>`. Com `MEM_LIMIT=2g` o passo final (wasm-opt) morre: a VM do Docker tem só 2 GB de swap. Para iterar: `SOURCE_FULL=0 PRECOMPRESS=0` (não serve para publicar). Antes: `docker run --rm --privileged parity-wasm:1 bash -c 'sync; echo 3 > /proc/sys/vm/drop_caches'`. Se o Docker não responder, abrir `C:\Program Files\Docker\Docker\Docker Desktop.exe` e esperar.
- **Nenhum navegador rodando durante o build** (testes em paralelo já derrubaram o link). Vigiar a memória: abaixo de 500 MB livres, `docker stop parity-build`. Mais em `docs/PARIDADE.md`, "Ferramentas", e na memória do projeto sobre os limites do build.
- Servidor: `npm run dev:wasm` (porta 8091; serve `tools/engine-probe/site/` primeiro, então mudanças em `site/index.html` valem sem build).
- Capturas e toques: `node tools/engine-probe/keys/web-session.mjs <pasta> <arquivo de passos>`, com `DEVICE=tablet` (iPad em pé, 820×1180), `tablet-land`, `tab` (Android em pé, 640×1024), `tab-land`, `phone`; sem `DEVICE`, o desktop. Passos: `open:<caminho com />`, `tap:x,y`, `swipe:`, `key:`, `type:`, `shot:nome`, `wait:ms`, `eval:js`, `quit` (lista completa no começo do script). Rodar um tamanho de cada vez. Partitura de teste: `tests/fixtures/canvas/triumph.mscz`.
- No navegador do computador, o modo tablet: `http://localhost:8091/?scale=1.5&touchbar=1` numa janela estreita.
- "Tela de toque" no código: no QML, `webTouchTarget > 0` (propriedade global) ou `WebTouchBarModel.isOpen`; no C++, `WebTouchTargets::isTouchScreen()`; na página, `touchScale !== 1`.
- O que já existe para diálogos e deve ser reaproveitado: `WebDialogFit` (diálogo maior que a página encolhe e rola, item 7a2), `installTouchTitleBars` em `distr/touchinput.js` (barra de título de 44 px, item 7a), `WebTouchTargets` (caixas, botões e campos numéricos maiores, item 7a4), popups que rolam (item 4e).

## O auditor (o que ele olha)

Em cada rodada, com o build publicado mais recente, nos quatro tamanhos de tablet (e o celular só para ver se nada piorou):

- **A tela principal**: Home, a partitura com e sem seleção, entrada de notas, a gaveta em cada aba, o mixer, a barra de status, o menu da página.
- **Todos os diálogos que se abrem pelo menu**: New score (as duas páginas e os popups de armadura, compasso e andamento), Preferences (todas as páginas), Format > Style, Page settings, Add/remove instruments, Parts, Export, Print, Master palette (os editores de armadura e de compasso), Find/Go to, Transpose, os de texto (letra, acordes), About, e os menus de contexto (toque longo).
- **Acessibilidade**: alvos de toque (44 CSS px), texto pequeno, contraste nos temas claro, escuro e alto contraste, nomes para leitor de tela (botões de ícone da página, abas laterais, teclas da barra de toque), ordem de foco, teclado da tela cobrindo campos, movimento reduzido. Escrever em `docs/EVIDENCE.md` o que o Qt para WebAssembly não expõe a um leitor de tela (limite da plataforma, não um item).

Ele classifica cada achado: **P1** (impede ou corta uma função no tablet), **P2** (difícil ou cansativo com o dedo, ou falha de acessibilidade), **P3** (acabamento). Itens P1 e P2 entram na "Fila", agrupados em lotes que cabem num build. P3 entram só se a rodada não tiver P1 nem P2; se só sobrar P3 que já foi tentado, ou o que sobrou for limite da plataforma, a auditoria é **LIMPA**.

## Relatório dos agentes

Todo agente termina com este bloco, e só ele:

```
STATUS: PRONTO | LIMPO | BLOQUEADO
LOTE: <nome do lote, ou "auditoria N">
FEITO: <2 a 4 linhas>
COMMIT: <hash curto, ou "nenhum">
PUBLICADO: <tag no Coolify, ou "não">
DECISÕES: <as decisões tomadas sozinho, ou "nenhuma">
PROBLEMA: <só se BLOQUEADO: o que travou e o que tentou>
```

## Fila

Cada lote é um build. O executor faz o primeiro lote não marcado e marca `[x]` ao terminar.

- [x] **Lote A: sobras da arrumação de 2026-11-14.** (1) A marca de "não salvo" com uma partitura só: no toque a linha da aba some e a marca vai junto; mostrá-la em outro lugar visível. (2) A barra de notas ainda rola de lado em pé (cerca de 30 botões): achar um jeito sem gastar altura fora da entrada de notas. (3) Atualizar e rodar as verificações antigas de toque, que esperam o desenho anterior: `keys/instruments-check.mjs`, `touchbar-check`, `drawers-check`, `tablet-check`. (4) Árabe (direita para a esquerda) com os botões da página sobre a linha de menus. (5) O celular (`DEVICE=phone`) com o desenho novo.
- [ ] **Auditoria 1** (o auditor preenche os lotes seguintes aqui, abaixo desta linha).

## Decisões tomadas

- 2026-11-14 (usuário): só em toque; desktop igual; diálogos podem diferir no tablet; o ciclo roda sem perguntar.
- 2026-11-14 (lote A): a marca de "não salvo" com uma partitura só vai para o começo da barra de status, com o texto da própria aba ("*nome"). Motivo: no toque estreito o lado esquerdo da barra de status fica vazio (o MuseScore esconde a descrição da seleção quando há o menu ···); trazer a linha da aba de volta gastaria 39 px quase o tempo todo, e o título do navegador não aparece num app em tela cheia.
- 2026-11-14 (lote A): a barra de notas no toque estreito mostra o que cabe e um "More" (⋯) com o resto num quadro, que fecha depois de cada botão, como um menu. Motivo: padrão conhecido de barra de ferramentas estreita (editores de texto, e o ··· da própria barra de status do MuseScore); uma segunda linha só na entrada de notas faria a partitura pular a cada N e Esc e ainda não caberia no Android em pé nem no celular. Altura gasta: nenhuma.
- 2026-11-14 (lote A): os dois botões da página ficam 44 × 44 px (critério do item 4a) no mesmo espaço de 96 px, e se escondem enquanto a janela de um diálogo chega ao canto deles (a barra de título do New score, com o botão de fechar, ficava embaixo no tablet deitado e no celular).
- 2026-11-14 (lote A): em árabe, só o menu ⋯ da página muda (todo da direita para a esquerda); o app não espelha a tela, como o MuseScore Studio, então os botões continuam à direita, no fim da linha de menus.
- 2026-11-14 (lote A): numa barra de status de toque estreita, a barra de carregamento do som fica com 64 de largura e sem o título (abaixo de 640 px lógicos) e "Page view" fica só com o ícone (abaixo de 400, o celular), para o zoom e o nome da partitura caberem.

## Rodadas

- 2026-11-14, commit `3478126`, sem agente: a barra da página no canto da linha de menus, as abas laterais, a largura da página como zoom padrão, a linha da aba escondida com uma partitura, a barra de teclas em uma linha no Android em pé, Play à vista, a barra de status com zoom sempre visível. Evidência: `docs/EVIDENCE.md`, "The tablet layout, cleaner and with more room for the score". Publicado no Coolify como `4.7.6-3478126` (site 200, `.wasm` em Brotli).
- 2026-11-14, commit `bc1a348`, lote A (agente executor): a marca de "não salvo" no começo da barra de status com uma partitura só, a barra de notas com "More" em vez de rolar, os dois botões da página com 44 px e escondidos sob a barra de título de um diálogo, o menu da página em árabe, a barra de status estreita com o zoom à vista; `instruments-check` 60/60, `touchbar-check` 22/22, `drawers-check` 22/22, `tablet-check` 138/138; desktop idêntico. Evidência: `docs/EVIDENCE.md`, "The tablet, lote A". Publicado no Coolify como `4.7.6-bc1a348` (site 200, `.wasm` em Brotli).
