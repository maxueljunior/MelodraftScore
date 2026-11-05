# Paridade com o MuseScore Studio

**Objetivo, definido pelo dono do projeto em 2026-11-05:** o app tem que ter todas as funções do MuseScore Studio 4.7.6, exatamente iguais, na web. Não é um visualizador nem um subconjunto.

Este arquivo é o ponto de partida de toda sessão. Para retomar o trabalho: `/clear`, depois `/continuar`.

## Próximo passo

**Fase atual, definida pelo dono do projeto em 2026-11-05: um protótipo para validar a ideia.** A ideia é usar o MuseScore de qualquer lugar, pelo navegador, e tem que ser o mesmo app, com as mesmas funções. Por isso o trabalho vai para a **versão WebAssembly**. A versão com Verovio fica parada, sem ser apagada; o próximo item dela seria os modos de inserção e por duração (`docs/note-input-plan.md`, "Not done yet").

Ordem do protótipo, um item por sessão:

1. **Medir o carregamento.** *Simulação feita em 2026-11-05* (`docs/EVIDENCE.md`, seção 8, "Load time, memory and key response"): com 4G rápida e processador 4× mais lento, o app fica pronto em 120 s como é servido hoje e em 49 s com gzip; cada tecla aparece em cerca de 130 ms; a página usa uns 390 MB. **Falta abrir num celular e num tablet de verdade**, incluindo Safari no iPhone ou iPad se houver um. Não há aparelho ligado a este computador, então isso depende do usuário. Para testar na mesma rede Wi-Fi: `HOST=0.0.0.0 npm run dev:wasm` (o servidor manda gzip, que é o que o navegador aceita por http) e abrir `http://<endereço deste computador>:8091` no aparelho. Por http, salvar vira download e a área de transferência muda; para tudo funcionar é preciso HTTPS (por exemplo, `tailscale serve`, se o aparelho tiver Tailscale).
2. **Reduzir o download.** *Feito em 2026-11-05* (`docs/EVIDENCE.md`, seção 8, "Smaller download and browser cache"): sem os nomes de função e com Brotli, o download caiu de 104 MB para 21,8 MB, e o app fica pronto em 38,5 s com 4G rápida e processador 4× mais lento (antes eram 120 s, ou 49 s com gzip). Na segunda visita só 2 KB são baixados e o app fica pronto em 13 s. Por http num endereço de rede o Chrome só aceita gzip (31,1 MB). Numa janela anônima o `.wasm` é baixado de novo a cada visita.
3. **Áudio e reprodução (próximo):** investigar por que `MuseAudio.js` não é gerado e o que falta para tocar a partitura. É o item mais pesado; se não couber no navegador, perguntar ao usuário. Começar por `src/web/` e pelo `CMakeLists` do módulo de áudio na tag `v4.7.6`, e pelo `audioworker.js` e `audio_worklet_processor.js` que já estão em `distr/`.
4. **Abrir e salvar arquivos do computador** do usuário, e conferir os menus File, Edit e View contra o app real (lista em `docs/EVIDENCE.md`, seção 8, "Saving, menus and shortcuts").
5. **Antes de mostrar a outras pessoas:** a lista "Antes de publicar a versão WebAssembly", abaixo.

"De qualquer lugar" inclui celular, tablet e computador. **Decisão pendente do usuário, depois do teste em aparelhos reais:** no celular, manter a mesma interface do computador (o mesmo app, mas apertado numa tela pequena) ou adaptar a disposição para toque e tela pequena, com as mesmas funções por baixo. Ainda a confirmar: quem vai testar e o que conta como validado.

Rode uma tarefa pesada de cada vez. Para o build, use `memory-guard.ps1` junto, com caminhos absolutos, e confira `docker ps` depois de qualquer encerramento (`docker stop parity-build`). Se a memória estiver curta: `MEM_LIMIT=3g MEM_SWAP_LIMIT=5g JOBS=2 bash tools/engine-probe/rebuild.sh <nome>`.

## As duas versões

**Decisão do usuário em 2026-11-05:** o projeto será aberto, e haverá duas versões, sem apagar nenhuma delas.

| Versão | Comando | Endereço | Trabalho |
|---|---|---|---|
| Verovio, com o código em TypeScript de `src/` | `npm run dev` | `http://localhost:5173` | Fases 1 a 8, reescrevendo cada função |
| MuseScore em WebAssembly, de `tools/engine-probe/` | `npm run dev:wasm` | `http://localhost:8091` | Corrigir o que falta no alvo web |

Se `.cache/phase0/out/web` não existir, gere o build com `bash tools/engine-probe/rebuild.sh <nome>`. O `.wasm` não vai para o Git.

**Antes de publicar a versão WebAssembly:**

- Publicar o código-fonte com o patch em `overlay/`, com um link visível na página. Hoje o link aponta só para o MuseScore original.
- Tirar o nome e os ícones do MuseScore da interface.
- Conferir as licenças do Qt e das outras bibliotecas.
- Servir por HTTPS, com os arquivos `.br` de `precompress.mjs` e os cabeçalhos de cache de `serve.mjs`. Sem HTTPS, o navegador só aceita gzip. Os nomes de função já saem do `.wasm` (`strip-names.sh`).

## Como trabalhar

1. Pegue o primeiro item não feito da fase atual. Faça um item, ou um grupo pequeno de itens ligados, por sessão.
2. Veja como o original se comporta: leia o código da tag `v4.7.6` e, sempre que possível, grave o comportamento no app instalado.
3. Implemente, teste e compare com o app real. "Igual" significa comparado com o app real, não parecido.
4. Marque `[x]` em `docs/parity-actions.md` só depois dessa comparação. Registre o resultado em `docs/EVIDENCE.md`.
5. Antes de parar, atualize "Próximo passo" e "Estado", e diga ao usuário para rodar `/clear` e `/continuar`.

Regras:

- **Falar em português** com o usuário.
- **Avisar antes** de gravar no app real por teclado, porque isso toma o foco do teclado por minutos.
- **Commit a cada item concluído,** com os testes passando, no branch `paridade`. O usuário autorizou isso em 2026-11-05. Não fazer push nem mexer em `main` sem ele pedir.
- **Perguntar só** quando a decisão for mesmo do usuário, como apagar trabalho já feito ou aceitar uma exceção da lista abaixo.
- **Ser franco no relatório:** dizer o que foi comparado com o app real, o que só seguiu o código-fonte e o que ficou diferente.

## Ferramentas

| Para quê | O que usar |
|---|---|
| Código do original | Clone em `.cache/ms` (fora do controle de versão). Ler com `git -C .cache/ms show HEAD:<caminho>`. Se não existir: `git clone --filter=blob:none --no-checkout --depth 1 --branch v4.7.6 https://github.com/musescore/MuseScore.git .cache/ms` |
| Resultado real sem janela | `"C:\Program Files\MuseScore 4\bin\MuseScore4.exe" -o saida.musicxml entrada.mscz` |
| Gravar o comportamento da interface | `tools/record-note-input.ps1` é o modelo. O que limpar depois está na memória `musescore-oracle-testing` |
| Compilar o MuseScore para WebAssembly | `tools/engine-probe/`: imagem Docker `parity-wasm:1`, volume `parity-ms`, `rebuild.sh` |
| Inspecionar o executável | MCP `rea`: abre o `.exe` e confere o SHA-256, mas strings, símbolos e descompilação falham, porque nenhum provedor aceita PE aqui. `inspect_wasm_artifact` precisa de WABT, que não está configurado |
| Documentação de bibliotecas (Verovio, Vite, Playwright...) | MCP `context7` |
| Comparar teclas e salvamento na versão WebAssembly | `tools/engine-probe/keys/`: `run-real.ps1` (app real), `run-web.mjs` (Chrome), `compare.mjs` (compara os `.mscz`) e `check-save.mjs` (caminhos de salvar e menus). Use o Chrome real: o navegador sem interface do Playwright não cola |
| Medir carregamento, memória e teclas na versão WebAssembly | `tools/engine-probe/measure-load.mjs` (rede e processador limitados; `--warm` mede a segunda visita com um perfil em disco), `summarize-load.mjs` (tabela) e `probe-touch.mjs` (tela de celular emulada). O antivírus deste computador injeta um script nas páginas http; ver a seção 8 de `docs/EVIDENCE.md` |
| Reduzir o download da versão WebAssembly | `strip-names.sh` (tira os nomes de função e guarda a cópia com nomes em `.cache/phase0/out/MuseScoreStudio.names.wasm`) e `precompress.mjs` (gera `.gz`, `.br` e `.zst`; o Brotli leva uns 4 minutos). O `rebuild.sh` roda os dois. `serve.mjs` escolhe a menor versão que o navegador aceita; `COMPRESS=gzip` ou `COMPRESS=none` restringem |
| Testes | `npm test` e `npm run test:e2e`. Os cuidados com o shell estão na memória `rtk-shell-pipes` |

## Fases

### Fase 0: motor de gravura (concluída: manter as duas versões)

Hoje o Verovio desenha as notas, então o desenho nunca será exatamente igual ao do MuseScore. As 416 ações de notação também estariam sendo reescritas uma a uma em TypeScript.

O código do MuseScore tem um alvo web próprio, em `src/web/`, com Qt para WebAssembly e Emscripten. Respostas até agora (detalhes em `docs/EVIDENCE.md`, seção 8):

- [x] **O que `src/web/` compila hoje, e o que ele já faz?** Na tag `v4.7.6`, nada: a configuração falha. Com 29 arquivos alterados (`tools/engine-probe/overlay/`), o app inteiro compila e abre no Chromium, com partitura, entrada de notas e recálculo do layout. Não é só um visualizador.
- [x] **Dá para compilar `src/engraving` para WebAssembly sem Qt?** Sim, a biblioteca compila (`libengraving.a`, 34,7 MB). O programa de teste não linkou, porque `exportmusicxml.cpp` usa um tipo do Qt, e nada foi executado. Ainda faltaria um provedor de fontes real.
- [x] **Tamanho e tempo (versão com Qt e com os módulos de importação e exportação):** `.wasm` de 104 MB, 32,6 MB com gzip, ainda com os nomes de função. Em localhost, `goldberg` (119 páginas) abriu em 4 a 5 s, e as outras em até 524 ms. Falta medir com rede real.
- [x] **É igual ao app real?** Nas posições, sim em 6 das 8 partituras, incluindo as 119 páginas de `goldberg`, desde que a migração automática esteja desligada. As outras 2 diferem por causa de fontes e largura de texto. Nenhuma página é idêntica em pixels. Na única conferida a olho, a diferença está no texto. Só exportações de arquivo foram comparadas, não a tela nem a interação.
- [x] **O que fazer com o código atual em TypeScript?** Continua como uma versão própria. Nada foi apagado.

**Custos da versão WebAssembly:** o download grande, a interface desenhada em canvas (sem HTML) e a necessidade de manter o patch a cada versão do MuseScore. A largura de texto pode não chegar a ser idêntica à do app no Windows; a causa ainda não foi investigada. **Custo de manter as duas:** cada função da versão com Verovio continua sendo reescrita à mão, e o desenho das notas dela nunca será exatamente igual ao do app real.

**O alvo web não dá paridade sozinho.** Ainda faltam, entre outros: painéis encaixáveis, acessibilidade, MIDI, espaços de trabalho, plugins e áudio (`MuseAudio.js` não é gerado), além de vários itens de menu.

Se a recomendação final for trocar de motor, **perguntar ao usuário antes de descartar qualquer coisa**.

### Fase 1: terminar a entrada de notas

Lista em "Not done yet" de `docs/note-input-plan.md`: quiálteras (feitas, menos quiálteras aninhadas e o diálogo Other…), modos de inserção e de duração primeiro, troca de altura, tempo real, MIDI, percussão, tablatura.

### Fase 2: edição de notação

O restante das 416 ações em `docs/parity-actions.md`: copiar e colar, seleção, inversão, transposição, ligaduras, intervalos, compassos, quebras e assim por diante.

### Fase 3: paletas e inspetor

As paletas que faltam (hoje são 7 de 29) e o inspetor de propriedades (`src/inspector`).

### Fase 4: reprodução

Reprodução, mixer e sons. Ver as exceções abaixo.

### Fase 5: partes e layout

Partes, configurações de página, estilo, formatação.

### Fase 6: arquivos

Salvar `.mscz`, exportar PDF, PNG, SVG, MIDI, áudio e Braille, importar os outros formatos (`src/importexport`), impressão.

### Fase 7: painéis

Teclado de piano, percussão, linha do tempo, navegador, filtro de seleção, histórico de desfazer.

### Fase 8: o resto do aplicativo

Preferências, espaços de trabalho, atalhos personalizados, plugins, acessibilidade, as outras caixas de busca.

## Exceções a confirmar com o usuário

Estes itens podem não ser possíveis em um navegador, ou não dependem só de código. Ainda não foram investigados nem aceitos como exceção. Quando a fase chegar neles, investigar e perguntar.

- **MuseSounds e Muse Sampler:** bibliotecas de som de terceiros, com licença própria.
- **Plugins VST:** um navegador não carrega plugins nativos.
- **Muse Hub, conta e publicação online:** dependem de serviços de terceiros.
- **Atualizador e janelas nativas:** não se aplicam a um site da mesma forma.
- **Nome e marca:** o projeto é independente e não pode se passar pelo MuseScore. Função igual não inclui usar a marca.

## Estado

Atualizado em 2026-11-05.

- **Feito:** Find / Go to, abrir e salvar MusicXML, parte das paletas, instrumentos, modelos, entrada de notas básica e quiálteras na entrada de notas (Ctrl+2 a Ctrl+9: 25 de 25 cenários iguais ao app real; detalhes em `docs/EVIDENCE.md`, seção 5).
- **Fase 0:** concluída. As duas versões abrem a mesma partitura no navegador, e o código em `src/` não mudou.
- **Versão WebAssembly:** salva, e os menus e os atalhos de desfazer, refazer, copiar, recortar, colar, excluir e `Esc` funcionam. Com as mesmas teclas, o `.mscx` salvo é igual ao do app real em 14 de 14 cenários. Só o Chrome foi testado. As diferenças e o que não foi testado estão em `docs/EVIDENCE.md`, seção 8.
- **Carregamento da versão WebAssembly (simulado, 2026-11-05):** download de 21,8 MB com Brotli. O app fica pronto em 38,5 s com 4G rápida e processador 4× mais lento, em 142 s com 4G lenta, e em 13 s na segunda visita (antes: 120 s sem compressão e 49 s com gzip). Teclas em cerca de 130 ms (4×) e 250 ms (6×). Memória do WebAssembly de 157 MB, ou 325 MB com uma partitura de 119 páginas. Na tela de celular emulada, a interface de computador fica apertada, mas o toque funciona. Nenhum aparelho real foi testado.
- **Testes:** 205 de unidade (1 pulado porque depende de arquivo ausente) e 32 de navegador passando em 2026-11-05. Com o `.wasm` sem nomes e em Brotli: `check-save.mjs` 33 de 33, e os 14 cenários de teclas com o `.mscx` igual ao do app real.
- **Ações:** o total marcado está no topo de `docs/parity-actions.md`.
- **Tamanho real:** isto é trabalho para muitas sessões. A gravura, a reprodução e os formatos de arquivo são projetos grandes por si só.
