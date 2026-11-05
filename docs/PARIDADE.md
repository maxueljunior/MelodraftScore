# Paridade com o MuseScore Studio

**Objetivo, definido pelo dono do projeto em 2026-11-05:** o app tem que ter todas as funções do MuseScore Studio 4.7.6, exatamente iguais, na web. Não é um visualizador nem um subconjunto.

Este arquivo é o ponto de partida de toda sessão. Para retomar o trabalho: `/clear`, depois `/continuar`.

## Próximo passo

**Fase 0: decidir o motor de gravura.** Faça isto antes de qualquer outra frente, porque o resultado muda o que vale a pena escrever nas outras fases.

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
| Inspecionar o executável | MCP `rea`. Não há decompilador de Windows configurado |
| Documentação de bibliotecas (Verovio, Vite, Playwright...) | MCP `context7` |
| Testes | `npm test` e `npm run test:e2e`. Os cuidados com o shell estão na memória `rtk-shell-pipes` |

## Fases

### Fase 0: motor de gravura (próxima)

Hoje o Verovio desenha as notas, então o desenho nunca será exatamente igual ao do MuseScore. As 416 ações de notação também estariam sendo reescritas uma a uma em TypeScript.

O código do MuseScore tem um alvo web próprio, em `src/web/`, com Qt para WebAssembly e Emscripten. Ninguém testou ainda até onde ele vai. Investigar e responder:

- [ ] O que `src/web/` compila hoje, e o que ele já faz (só ver, ou também editar)?
- [ ] Dá para compilar `src/engraving` para WebAssembly sem a interface Qt? Qual o tamanho do download e o tempo para abrir uma partitura?
- [ ] O que fazer com o código atual em TypeScript, incluindo a entrada de notas?

Escrever a resposta e a recomendação aqui. Se a recomendação for trocar de motor, **perguntar ao usuário antes de descartar qualquer coisa**.

### Fase 1: terminar a entrada de notas

Lista em "Not done yet" de `docs/note-input-plan.md`: quiálteras, modos de inserção e de duração primeiro, troca de altura, tempo real, MIDI, percussão, tablatura.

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

- **Feito:** Find / Go to, abrir e salvar MusicXML, parte das paletas, instrumentos, modelos, entrada de notas básica.
- **Testes:** 175 de unidade (1 pulado porque depende de arquivo ausente) e 31 de navegador passando.
- **Ações:** o total marcado está no topo de `docs/parity-actions.md`.
- **Tamanho real:** isto é trabalho para muitas sessões. A gravura, a reprodução e os formatos de arquivo são projetos grandes por si só.
