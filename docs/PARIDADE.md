# Paridade com o MuseScore Studio

**Objetivo, definido pelo dono do projeto em 2026-11-05:** o app tem que ter todas as funções do MuseScore Studio 4.7.6, exatamente iguais, na web. Não é um visualizador nem um subconjunto.

Este arquivo é o ponto de partida de toda sessão e de todo agente. Para o trabalho seguir sozinho, item após item: `/orquestrar` (ver "Modo automático"). Para fazer um item só, nesta conversa: `/continuar`.

## Próximo passo

**Fase atual, definida pelo dono do projeto em 2026-11-05: um protótipo para validar a ideia.** A ideia é usar o MuseScore de qualquer lugar, pelo navegador, e tem que ser o mesmo app, com as mesmas funções. Por isso o trabalho vai para a **versão WebAssembly**. A versão com Verovio fica parada, sem ser apagada; o próximo item dela seria os modos de inserção e por duração (`docs/note-input-plan.md`, "Not done yet").

Já feito no protótipo:

- **Medir o carregamento,** em simulação, em 2026-11-05 (`docs/EVIDENCE.md`, seção 8, "Load time, memory and key response"). O teste em aparelhos de verdade ficou para o fim, no item 4.
- **Reduzir o download,** em 2026-11-05 (`docs/EVIDENCE.md`, seção 8, "Smaller download and browser cache"). Sem os nomes de função e com Brotli, o download caiu de 104 MB para 21,8 MB, e o app fica pronto em 38,5 s com 4G rápida e processador 4× mais lento (antes eram 120 s, ou 49 s com gzip). Na segunda visita só 2 KB são baixados e o app fica pronto em 13 s. Por http num endereço de rede o Chrome só aceita gzip (31,1 MB). Numa janela anônima o `.wasm` é baixado de novo a cada visita.

Ordem do que falta, um item por agente ou sessão:

**Ordem decidida pelo usuário em 2026-11-06 (detalhes em `docs/PLANO-BASICO.md`): primeiro o básico.** Siga esta ordem, que passa à frente da numeração abaixo:

1. ~~2d (imprimir)~~, feito em 2026-11-06;
2. **(próximo)** o item 5 (conferir o básico do editor): 5a e 5b feitos em 2026-11-06; o próximo é o 5c, depois 5d, 5e e 5f;
3. o item 6 (usabilidade no celular e no tablet, por simulação);
4. o item 3.

Só depois vêm os outros subitens do item 2: 2c3, 2e, 2f, 2g e 2i. O 2h precisa do usuário. O item 4 fica por último.

1. **Áudio e reprodução,** dividido em subitens:
   - [x] **1a. Gerar o `MuseAudio.js` e tocar a partitura** (2026-11-05, `docs/EVIDENCE.md`, seção 8, "Audio and playback"). O motor de áudio é um projeto CMake separado (`src/web/audioengine`), que o `rebuild.sh` agora compila com `build-audio.sh`. Espaço toca do início e pausa; o som de `rich-fixture` bate com a exportação de áudio do app real (volume 0,08 dB de diferença, alturas com mediana 0,9998).
   - [x] **1b. Reprodução a partir de uma seleção e durante a edição** (2026-11-05, `docs/EVIDENCE.md`, seção 8, "Playback from a selection and while editing"). Tocar a partir de uma nota ou seleção, clicar em notas tocando, voltar ao início e ouvir a nota ao editar se comportam como no app real; o cursor e a barra foram comparados com a reprodução ao vivo dele, e repetições, mudanças de andamento e bateria com a exportação de áudio. Defeito corrigido: depois de clicar num botão de barra, nenhuma tecla chegava ao app. O som ao vivo do app real não foi gravado: o Kaspersky pede permissão de microfone para o gravador.
   - [x] **1c. Barra de reprodução: loop e marcadores de loop, metrônomo, contagem inicial, tocar repetições, tocar cifras, velocidade** (2026-11-05, `docs/EVIDENCE.md`, seção 8, "Playback toolbar"). O som de cifras ligadas e desligadas, repetições desligadas e metrônomo bate com a exportação de áudio do app real com a mesma opção (`real-export-wav.ps1`); o loop, os marcadores, a contagem e a velocidade de 50% foram comparados com a reprodução ao vivo dele. Defeito corrigido: com a contagem inicial, a reprodução nunca começava, porque o motor de áudio travava esperando por si mesmo (`overlay/.../sequenceplayer.cpp`). O som ao vivo do app real continua sem gravar.
   - [x] **1d. Mixer e configuração de reprodução** (2026-11-05, `docs/EVIDENCE.md`, seção 8, "Mixer, playback setup and audiosettings.json"). O mixer abre por View, `F10` e o botão Mixer, embaixo, na largura toda, com os mesmos canais, seções, menus e lista de sons do app real; Playback setup abre o mesmo diálogo. Mudo, solo, pan, volume, volume geral e a troca de som tocam como na exportação de áudio do app real, e o `audiosettings.json` salvo depois dos mesmos cliques tem os mesmos dados e a mesma ordem de faixas. Defeitos corrigidos: o som padrão saía salvo com a chave vazia em vez de `soundFontName`, e as faixas saíam em outra ordem. O painel não pode ser redimensionado nem desacoplado. **Muse Sounds e VST:** investigados e aceitos como exceção pelo usuário em 2026-11-05 (abaixo, em "Exceções a confirmar").
   - [x] **1e. Custo do som no carregamento** (2026-11-05, `docs/EVIDENCE.md`, seção 8, "The sound font: when it downloads, where it is kept, and its memory"). A fonte `MS Basic.sf3` (51,3 MB, a mesma, sem mudar o som) agora só é baixada no primeiro clique ou tecla, vai direto para o motor de áudio e fica guardada no Cache Storage, conferida com o servidor a cada visita (um `304` de 300 bytes). A memória do app caiu de 517 para 157 MB, e a do processo da página de cerca de 1.050 para 700 MB. Defeito corrigido: uma partitura aberta antes de a fonte chegar ficava muda mesmo depois de ela chegar; agora o som do app começa quando o motor já tem a fonte. Só o motor (`MuseAudio.js`) foi recompilado. O app real não tem nada a comparar aqui (lê a fonte do disco); o som continua igual à exportação dele. Na primeira visita com rede lenta, a barra de reprodução fica cinza enquanto a fonte baixa (52 s em 4G rápida), sem aviso.
   - [x] **1f. Guardar as configurações entre visitas** (2026-11-05, `docs/EVIDENCE.md`, seção 8, "Settings kept between visits"). O app web grava o mesmo `MuseScore4.ini` do app real (`/home/web_user/.config/MuseScore/`, na memória da página); agora a página copia esse arquivo para o `localStorage` a cada gravação e o devolve antes de o app começar (`distr/keptfiles.js`). Metrônomo, contagem inicial e "Play repeats" voltam como estavam depois de recarregar, e o app real, com as mesmas linhas no `MuseScore4.ini` dele, exporta com metrônomo e sem repetições, ou seja, lê o arquivo que a web escreveu. Sem build do app: só os scripts da página. A cópia antiga de 51 MB da fonte em `emscripten_filesystem` agora é apagada no início. Diferenças: outra aba só vê a mudança depois de recarregar (o app real com duas janelas passa na hora), e o que o app real guarda fora desse arquivo (painéis abertos, arquivos recentes, atalhos, paletas) continua sem ser guardado na web. A janela do app real não foi usada, porque havia um `MuseScore4.exe` aberto, talvez do usuário.
   - [x] **1g. SoundFonts do usuário** (2026-11-06, `docs/EVIDENCE.md`, seção 8, "User SoundFonts"). Um `.sf2` ou `.sf3` solto sobre o app ou escolhido no novo botão "Add SoundFont" da barra da página passa pelas mesmas perguntas do app real ("Do you want to add SoundFont…?", "File already exists…", "SoundFont installed"), fica guardado no IndexedDB do navegador e aparece em "SoundFonts ▸" no menu Sound do mixer, também nas visitas seguintes. O app real, com o mesmo arquivo na pasta SoundFonts dele, toca o `.mscz` que a web salvou igual à web (volume 0,02 dB de diferença, alturas com mediana 1,000; sem o arquivo, os dois voltam ao MS Basic do mesmo jeito). Só o app foi recompilado. Diferenças: a janela do app real não foi usada (havia um `MuseScore4.exe` aberto, talvez do usuário), não há como remover um SoundFont guardado a não ser limpando os dados do site, e cada visita carrega todos os guardados na memória do motor.
2. **Abrir e salvar arquivos do computador** do usuário, e conferir os menus File, Edit e View contra o app real (lista em `docs/EVIDENCE.md`, seção 8, "Saving, menus and shortcuts"), dividido em subitens:
   - [x] **2a. Abrir todos os formatos que o app real abre, e abrir e salvar pelos diálogos reais do navegador** (2026-11-06, `docs/EVIDENCE.md`, seção 8, "Opening every format, and the browser's real file dialogs"). O seletor do navegador agora oferece os mesmos 16 tipos do diálogo Open do app real, com os mesmos nomes e sem "All files" (só falta `.mscz~`, que o Chrome não aceita num seletor). Defeito corrigido: MIDI, `.kar`, BB, Overture, Bagpipe Music Writer, Capella `.cap` e MEI não abriam ("Cannot read file" ou "is corrupted"), porque esses importadores leem o arquivo com `QFile` ou `fopen`, e a web só o gravava no sistema de arquivos em memória do próprio app; agora vai para os dois. Com 20 arquivos tirados dos testes do próprio MuseScore, 19 abrem, e o `.mscz` salvo depois é igual à conversão do app real (`MuseScore4.exe -o`) em 19 de 19, menos a miniatura; uma partitura nova ou importada agora diz o sistema do usuário na etiqueta `platform`, como o app real. Diferenças: as pastas sem compressão (`.mscx`) não abrem (subitem 2g); os diálogos nativos do Windows não foram usados, porque a tela estava bloqueada: `keys/real-picker.mjs` está pronto e ainda precisa rodar com a tela desbloqueada (ele toma o teclado), e só então se vê se o Chrome pergunta antes de gravar por cima de um arquivo aberto.
   - [x] **2b. File: New, Open recent, Close, Project properties, Parts… e Quit** (2026-11-06, `docs/EVIDENCE.md`, seção 8, "File: New, Open recent, Close, Project properties, Parts… and Quit"). O menu File da web agora tem os itens do app real na mesma ordem (menos os dos subitens seguintes). New cria a partitura; com uma aberta, abre uma aba nova com o diálogo, como o app real abre outra janela. Open recent lista os arquivos abertos e salvos, com "Clear list of recent files", e os abre de novo também depois de recarregar a página: o `recent_files.json` do app fica guardado no navegador, e a página guarda no IndexedDB o acesso a cada arquivo. Close e Quit fazem a mesma pergunta do app real antes de fechar (a pergunta síncrona derrubava o app na web), e depois de "Save" só fecham quando o arquivo foi gravado. Project properties e Parts… abrem os seus diálogos. Defeitos corrigidos: reabrir uma partitura na mesma visita dava "empty document" (o app guardava um ponteiro para memória já liberada), e o nome escolhido no seletor de salvar não chegava ao app. Diferenças: a janela do app real não foi usada (tela bloqueada), só o código-fonte; sem a página Home depois do Close; Project properties mostra o caminho interno; Quit só fecha a aba se a página a abriu; Ctrl+N e Ctrl+W ficam com o Chrome; o navegador pode pedir permissão para reabrir um arquivo de outra visita, e esse pedido não apareceu nos testes.
   - [x] **2c. File > Export: o diálogo e os formatos de partitura** (2026-11-06, `docs/EVIDENCE.md`, seção 8, "File > Export: the dialog and the score formats"). O item Export… do menu File abre o mesmo diálogo do app real, e PDF, PNG, SVG, MIDI, MusicXML (os três tipos), Braille, MEI, MNX e LRC são gravados no computador do usuário: um arquivo pelo seletor de salvar do navegador, vários (cada parte ou cada página) numa pasta escolhida pelo seletor de pastas, com os nomes do app real; cancelar o seletor deixa o diálogo aberto, como no app real, e um arquivo que já existe na pasta faz a mesma pergunta "File already exists" (Replace, Replace all, Skip, Skip all). Com 4 partituras, comparando com o `MuseScore4.exe -o` e, para Braille e partes, com o diálogo do app real (a tela estava desbloqueada): MIDI, Braille e LRC iguais byte a byte, MEI e MNX iguais linha a linha (sem a data e os ids aleatórios), MusicXML igual em 2 das 4 e nas outras só posições movidas pela largura do texto, PDF com as mesmas páginas, tamanhos e fontes, PNG e SVG com as diferenças de texto já conhecidas da Fase 0. Ligado o módulo de Braille, com as 22 tabelas do padrão (187 KB). Diferenças: os diálogos nativos do Chrome não foram usados (o teste troca os seletores); vários arquivos vão para uma pasta, sem poder trocar o nome inicial; "Open destination folder on export" não faz nada; o nome "Braille (basic bar-over-bar)" sai sem a tradução para inglês americano do app real ("measure-over-measure"); os botões Cancel e Export… em ordem trocada (a ordem do Linux).
   - [x] **2c2. File > Export de áudio: MP3, WAV, OGG, FLAC e AAC** (2026-11-06, `docs/EVIDENCE.md`, seção 8, "File > Export of audio"). Os cinco formatos são gravados pelos mesmos escritores do app e pelos mesmos codificadores do motor (lame, opus, flac, fdk-aac, compilados sem mudança no `MuseAudio.js`); o motor grava o arquivo no worklet e manda os bytes de volta ao app pela porta do RPC. Com 4 partituras, comparando com o `MuseScore4.exe -o`: o mesmo tamanho em amostras nos 20 arquivos, os mesmos cabeçalhos, o mesmo volume, e diferença amostra por amostra bem abaixo do audível (WAV no máximo −119 dB na primeira exportação da visita; MP3, AAC e WAV com o mesmo tamanho em bytes); uma partitura de 66 minutos dá um MP3 de 63.154.049 bytes, igual ao do app real. MP3 a 48 kHz e 320 kBit/s, escolhidos no diálogo, também igual ao app real com as mesmas linhas no `MuseScore4.ini`. Partes, uma por arquivo, com os nomes do app real, e o diálogo de progresso "Exporting audio…" com Cancel (nada é gravado, e o arquivo vazio do seletor é apagado). Defeitos corrigidos: o diálogo de progresso abria sem aparecer quando a exportação começava com o diálogo Export ainda fechando; e exportar OGG derrubava o motor (a pilha de 64 KB do Emscripten estourava; agora 5 MB). Diferenças: enquanto o motor grava, o som do navegador para (ele grava no mesmo thread que toca); o Cancel volta ao app na hora, mas o motor só para depois de terminar o arquivo; exportações seguintes na mesma visita diferem um pouco mais (−68 a −85 dB); a janela do app real não foi usada, só o `-o` e o código-fonte.
   - [ ] **2c3. File > Export de vídeo: MP4.** O app real lista "MP4 video" (precisa do FFmpeg); na web o módulo de vídeo está desligado e o item não aparece.
   - [x] **2d. File > Print** (2026-11-06, `docs/EVIDENCE.md`, seção 8, "File > Print"). Print… volta ao menu File, no lugar do app real, e Ctrl+P funciona: o app pinta as páginas com o mesmo `paintPrint` e a mesma configuração de página do app real, num PDF, e a página o imprime num quadro escondido, pelo diálogo de impressão do navegador (impressora, páginas, cópias). Com 4 partituras (7 páginas), o que o Chrome imprime, comparado com o app real imprimindo em "Microsoft Print to PDF": as mesmas páginas, o mesmo tamanho de página, o desenho no mesmo lugar; só as bordas das linhas finas diferem (0,01% a 0,45% dos pixels a 100 dpi). Sem partitura, o item fica cinza. Num navegador que não mostra PDF dentro da página (Chrome no Android), o PDF é baixado. Nada foi mandado para uma impressora. Diferenças: o diálogo é o do Chrome, com prévia e sem a escolha de orientação; o "Save as PDF" sugere o nome da partitura (o do Windows não sugere nenhum); um tamanho de página fora do padrão fica com o tamanho da partitura (no app real, com o papel padrão da impressora); paisagem, partes, outros navegadores e celulares não foram testados.
   - [ ] **2e. Edit > Preferences** (o diálogo pode travar na web; ver "Known defects" em `docs/EVIDENCE.md`).
   - [ ] **2f. View: Full screen, Workspaces, Restore the default layout e as marcas dos painéis abertos.** Visto no item 5a: View > Palettes, Layout e Properties (F9, F7, F8) não fazem nada na web, nem pelo menu nem pela tecla (as ações dos painéis não têm quem as execute sem o módulo de painéis encaixáveis). E o Chrome fica com Ctrl+T (texto de pauta), Ctrl+N e Ctrl+W; em tela cheia, a Keyboard Lock API do Chrome deve deixar a página ficar com elas (não testado).
   - [ ] **2g. Pastas sem compressão (`.mscx`):** abrir e salvar a pasta inteira (no Open e no "Uncompressed MuseScore folder" do Save as). Na web o sistema de arquivos do app (`MemFileSystem`) não lista pastas, e o seletor de arquivo só entrega um arquivo.
   - [ ] **2h. Precisa do usuário: Save to cloud, Publish online e Convert file.** Os três dependem do MuseScore.com e do Audio.com (o Convert file envia o PDF ou a imagem para a conversão on-line). Estão na exceção "Muse Hub, conta e publicação online", ainda não aceita.
   - [ ] **2i. A página Home:** depois do Close, o app real mostra a Home (Scores, com os recentes em miniaturas, e as outras seções); a web mostra a área de partitura vazia (`musescore://home` não está registrado no alvo web). Visto no item 2b, só pelo código-fonte.
3. **Antes de mostrar a outras pessoas:** a lista "Antes de publicar a versão WebAssembly", abaixo. Os agentes fazem o que é código e conferência. Publicar o site, o código ou qualquer coisa fora deste computador depende do usuário.
4. **Por último, com o usuário: abrir num celular e num tablet de verdade.** Decisão do usuário em 2026-11-05: deixar para o fim. Incluir Safari no iPhone ou iPad, se houver. Não há aparelho ligado a este computador. Para testar na mesma rede Wi-Fi: `HOST=0.0.0.0 npm run dev:wasm` (o servidor manda gzip, que é o que o navegador aceita por http) e abrir `http://<endereço deste computador>:8091` no aparelho. Por http, salvar vira download e a área de transferência muda; para tudo funcionar é preciso HTTPS (por exemplo, `tailscale serve`, se o aparelho tiver Tailscale). Junto com esse teste, o usuário decide:
   - no celular, manter a mesma interface do computador (o mesmo app, apertado numa tela pequena) ou adaptar a disposição para toque e tela pequena, com as mesmas funções por baixo;
   - quem vai testar e o que conta como validado.
5. **Conferir o básico do editor** (pedido do usuário em 2026-11-06). Fazer, na web e no app real, o fluxo de um músico, e corrigir o que quebrar na web:
   - criar a partitura no assistente escolhendo os instrumentos;
   - adicionar e remover instrumentos (`instruments`) e trocar um instrumento (`change-instrument`);
   - definir título, compositor, armadura, fórmula de compasso e andamento;
   - escrever notas e pôr dinâmicas e articulações pelas paletas e pelo inspetor;
   - pôr letra e cifras;
   - gerar as partes.

   Marque as ações correspondentes em `docs/parity-actions.md`. Dividido em subitens depois de um levantamento do fluxo inteiro na web (5a), em que nada quebrou:
   - [x] **5a. Levantamento, assistente de nova partitura e instrumentos** (2026-11-06, `docs/EVIDENCE.md`, seção 8, "The basic editor, part 1"). Na web, o fluxo inteiro funciona: assistente, Layout > Add, Replace instrument, notas, dinâmica e articulação pelas paletas, inspetor, letra (Ctrl+L), cifras (Ctrl+K), Parts > Open all, e armadura, fórmula de compasso e andamento pelas paletas depois. O assistente (Flauta e Piano, Sol maior, 3/4, ♩ = 90, título, compositor) e as mudanças de instrumentos (adicionar Violino e Viola, remover a Viola, trocar a Flauta por Oboé) foram feitos com os mesmos cliques na janela do app real: o `.mscx` salvo é igual ao dele nos dois. Das teclas de um teclado de verdade, 18 de 21 chegam ao app; Ctrl+T (texto de pauta) abre uma aba nova no Chrome. Diferenças: plurais em inglês ("32 measure(s)" em vez de "32 measures", "Tempo(s)" em vez de "Tempo"), a ordem dos botões OK e Cancel, e a ordem das faixas no `audiosettings.json` depois de trocar instrumentos (subitem 5f). Sem build.
   - [x] **5b. Notas, dinâmicas e articulações** (2026-11-06, `docs/EVIDENCE.md`, seção 8, "The basic editor, part 2"). Três fluxos, cada um com os mesmos cliques e teclas na janela do app real e na web, a partir de `real-wizard.mscz`: pelo teclado (seis notas, Shift+S, Shift+V, Shift+N, Shift+O e Ctrl+D com `f`), pelas paletas e pela barra de entrada de notas (staccato numa seleção de três notas, crescendo, mf, acento, tenuto) e pelo Properties (posição de um acento e de uma dinâmica, cabeça em x, cabeça pequena). O `.mscx` salvo é igual ao do app real nos três, e também os outros arquivos, menos a miniatura. Na tela, os dois se comportam igual: o mesmo menu de dinâmicas do Ctrl+D, os dois Esc para sair, as mesmas seções do Properties. Sem build. Não testados: as outras células das paletas, o More, arrastar da paleta e os atalhos `<` e `>` (`add-hairpin`).
   - [ ] **5c. Letra, cifras e textos:** Ctrl+L e Ctrl+K com espaço, hífen e as setas; mudar título e compositor depois de criada a partitura (duplo clique, Add > Text); armadura, fórmula de compasso e andamento pelas paletas num compasso do meio; e `change-instrument` (o "Select instrument…" de uma mudança de instrumento, que é outra coisa que o Replace instrument do painel).
   - [ ] **5d. Partes:** o diálogo Parts, Open all, as abas, editar numa parte, e os `Excerpts/` do arquivo salvo comparados com o app real (`compare.mjs` já compara cada parte no seu caminho).
   - [ ] **5e. Barra de status:** a web não tem a barra de baixo do app real (Workspace, Concert pitch, Page view e zoom). Ver o que falta para mostrá-la e se as ações (`toggle-statusbar`, modos de visualização, zoom, concert pitch) funcionam.
   - [ ] **5f. Diferenças vistas no 5a que pedem um build:** (1) as traduções em inglês: o app real usa `musescore_en_US.qm` e `instruments_en_US.qm` (pelo idioma do sistema), e a web tem o módulo de idiomas desligado (`MUSE_MODULE_LANGUAGES OFF`) e nenhum `.qm`, e por isso mostra os textos de origem ("measure(s)", "Tempo(s)", "Braille (basic bar-over-bar)"); (2) a ordem dos botões dos diálogos pelo sistema do usuário (`ButtonBoxModel::chooseButtonLayoutType`), como a etiqueta `platform` já faz; (3) a ordem das faixas do `audiosettings.json` seguindo a sequência real de inclusões e remoções no mapa (`overlay/src/project/internal/projectaudiosettings.cpp`). As outras línguas (o app real segue o idioma do sistema) entram no 2e, com Preferences > Language.
6. **Usabilidade no celular e no tablet, por simulação** (pedido do usuário em 2026-11-06). Avaliar no Chrome deste computador, simulando celular e tablet: tela, toque, processador mais lento e o limite de memória do Safari no iPhone.
   - Ver o que funciona com o dedo, o que fica pequeno demais e o que depende de teclado, mouse ou botão direito, e se a memória (cerca de 700 MB) cabe.
   - **Não passar nenhuma tarefa ao usuário.** Ele quer só saber se a usabilidade vai ser boa.
   - Devolver uma avaliação e uma recomendação entre manter a interface, fazer uma adaptação leve (barra de toque, painéis em gavetas, pinça para zoom; 1 a 2 semanas) ou fazer uma disposição completa para celular (1 a 2 meses), e dizer se a memória precisa vir antes.
   - Isso não substitui o item 4.

O modo automático para quando chegar ao item 4.

Rode uma tarefa pesada de cada vez. Para o build, use `memory-guard.ps1` junto, com caminhos absolutos, e confira `docker ps` depois de qualquer encerramento (`docker stop parity-build`). Se a memória estiver curta: `MEM_LIMIT=3g MEM_SWAP_LIMIT=5g JOBS=2 bash tools/engine-probe/rebuild.sh <nome>`. No item 1d, com cerca de 2 GB livres, só `MEM_LIMIT=2g MEM_SWAP_LIMIT=10g JOBS=1` e o vigia em 400 MB (`memory-guard.ps1 <log> 400`) conseguiram linkar. Se o link for interrompido, o `rebuild.sh` copia mesmo assim um `.wasm` quebrado por cima do que funcionava: só teste depois de um build que terminou com `docker exit 0`.

Decisão do usuário em 2026-11-05: se o sistema fechar algo por falta de memória, o modo automático para e pede ao usuário para fechar programas pesados (Riot Client, Steam). Depois de o usuário avisar, o mesmo item é retomado.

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
5. Antes de parar, atualize "Próximo passo" e "Estado".

Regras:

- **Falar em português** com o usuário.
- **Gravar no app real por teclado pode ser feito sem avisar.** Isso toma o teclado e o mouse por minutos. Decisão do usuário em 2026-11-05, para o modo automático. Feche o app e limpe depois, como diz a memória `musescore-oracle-testing`.
- **Commit a cada item concluído,** com os testes passando, no branch `paridade`. O usuário autorizou isso em 2026-11-05. Não fazer push nem mexer em `main` sem ele pedir.
- **Perguntar só** quando a decisão for mesmo do usuário, como apagar trabalho já feito ou aceitar uma exceção da lista abaixo.
- **Ser franco no relatório:** dizer o que foi comparado com o app real, o que só seguiu o código-fonte e o que ficou diferente.

## Modo automático

Pedido do usuário em 2026-11-05: o trabalho segue sozinho, sem ele precisar rodar `/clear` e `/continuar` a cada item. Funciona como o runbook do projeto AgeOf:

```
ORQUESTRADOR (/orquestrar, sessão principal, contexto enxuto)
  |-- para cada item de "Próximo passo", na ordem:
  |     agente NOVO, com o contexto zerado -> faz UM item -> commit -> relatório curto
  |-- PRONTO: o orquestrador resume para o usuário e abre o próximo agente
  |-- BLOQUEADO ou PRECISA_DO_USUARIO: o orquestrador para e pergunta
```

**O agente executor** só conhece este arquivo, o repositório e o pedido do orquestrador. Ele:

1. Lê este arquivo inteiro, pega o primeiro item não feito de "Próximo passo" e segue "Como trabalhar" e as regras acima.
2. Faz **um** item, ou um subitem, se o item for grande demais para uma vez só. Nesse caso, escreve os subitens em "Próximo passo".
3. Não pergunta nada ao usuário diretamente. Se precisar de uma decisão dele, para sem fazer a parte que depende dela e devolve a pergunta pronta, com as opções e uma recomendação.
4. Antes de terminar: testes passando, `docs/EVIDENCE.md`, `docs/parity-actions.md`, "Próximo passo" e "Estado" atualizados, e commit no branch `paridade`. Encerra os servidores, navegadores e contêineres que abriu.
5. Devolve só isto, em português, com até 15 linhas:

```
STATUS: PRONTO | BLOQUEADO | PRECISA_DO_USUARIO
ITEM: <nome do item>
COMMIT: <hash curto, ou "nenhum">
FEITO: <1 a 3 linhas>
COMPARADO COM O APP REAL: <o que foi, e o que não pôde ser>
DIFERENTE: <o que ficou diferente do app real>
PRÓXIMO: <o próximo item>
PERGUNTA: <só se não for PRONTO: a pergunta exata, as opções e a recomendação>
```

**Tentativas:** se o mesmo problema falhar 3 vezes depois de investigar a causa, pare com BLOQUEADO e explique o que foi tentado.

**Cuidados nesta máquina** (valem para todo agente):

- **Shell:** um hook (RTK) reescreve os comandos. Um `grep` no shell pode voltar vazio com o texto presente, e encadeamentos com `|` podem travar. Use as ferramentas Grep e Read para buscar; rode comandos longos com `< /dev/null > log 2>&1` e leia o log. Barras invertidas em scripts dentro do comando se perdem: escreva o script num arquivo e rode. Não há Python nem `gh` no Windows; o Python está na imagem `parity-wasm:1`.
- **Memória:** 15 GB, com pouca sobra se outros programas estiverem abertos. Uma tarefa pesada de cada vez. Nunca rode dois builds, nem um build junto com medições ou testes de navegador. Se o sistema encerrar processos por falta de memória, pare com BLOQUEADO em vez de reiniciar.
- **Processos:** encerre só pelo PID que você abriu ou pela porta do projeto (8091, 8092, 8093). Nunca encerre todos os `node.exe` ou `chrome.exe`. Os contêineres de outros projetos, como `treta-m8-e2e`, não são deste projeto: não mexa neles. Um `MuseScore4.exe` aberto pode ser do usuário.
- **App real:** antes de abrir o MuseScore com janela, faça backup de `%APPDATA%\MuseScore\MuseScore4.ini` e `%LOCALAPPDATA%\MuseScore\MuseScore4\recent_files.json`, e restaure depois. Pelo PowerShell, use `Start-Process ... -PassThru -Wait`, porque com `&` o comando volta antes de o arquivo ser escrito. O melhor oráculo para edições é digitar as mesmas teclas nos dois apps, salvar com `Ctrl+S` e comparar o `.mscx` (`tools/engine-probe/keys/`).
- **Navegador:** para a versão WebAssembly, use o Chrome real (`channel: 'chrome'`). O navegador sem interface do Playwright não cola.
- **Janela do app real em primeiro plano:** se o painel "Configurações rápidas" do Windows (ShellHost) ficar aberto, nenhum programa consegue a frente. `keys/play-real.ps1` manda um `Esc` só nesse caso, o que fecha o painel. **Gravar o som do computador** (`keys/loopback-record.ps1`) faz o Kaspersky pedir permissão de microfone: não responda; só o usuário pode.

## Ferramentas

| Para quê | O que usar |
|---|---|
| Código do original | Clone em `.cache/ms` (fora do controle de versão). Ler com `git -C .cache/ms show HEAD:<caminho>`. Se não existir: `git clone --filter=blob:none --no-checkout --depth 1 --branch v4.7.6 https://github.com/musescore/MuseScore.git .cache/ms` |
| Resultado real sem janela | `"C:\Program Files\MuseScore 4\bin\MuseScore4.exe" -o saida.musicxml entrada.mscz` |
| Gravar o comportamento da interface | `tools/record-note-input.ps1` é o modelo. O que limpar depois está na memória `musescore-oracle-testing` |
| Compilar o MuseScore para WebAssembly | `tools/engine-probe/`: imagem Docker `parity-wasm:1`, volume `parity-ms`, `rebuild.sh` (o app e depois o motor de áudio, `build-audio.sh`, que também pode rodar sozinho em cerca de um minuto; copie o `MuseAudio.js` de `build.artifacts` para `.cache/phase0/out/web`) |
| Comparar a reprodução com o app real ao vivo | `tools/engine-probe/probe-playback.mjs` (passos na versão WebAssembly: teclas, cliques, capturas, comandos ao motor de áudio, foco e som) e `summarize-playback.mjs` (linha do tempo, com a nota ouvida); `keys/play-real.ps1` (os mesmos passos no app real, com capturas no mesmo relógio); `track-cursor.mjs` e `compare-cursor.mjs` (posição do cursor em compassos e a diferença de tempo entre os apps). Passos usados: `keys/playback-web.txt` e `keys/playback-real.txt`. Partituras: `tests/fixtures/playback/` |
| Conferir o som da versão WebAssembly | `tools/engine-probe/probe-audio.mjs` (abre a partitura, clica, toca com Espaço, mede o nível, grava `record.wav` e o tráfego RPC entre o app e o motor) e `compare-audio.mjs` (compara com `MuseScore4.exe -o x.wav`: início, duração, volume ao longo do tempo e alturas). `real-export-wav.ps1` exporta o áudio do app real com opções da reprodução trocadas só naquela execução (metrônomo, repetições, cifras), e `wav-onsets.mjs` lista os ataques (cliques do metrônomo e da contagem). `probe-settings-persist.mjs` vê se as opções sobrevivem a recarregar a página e mostra o `MuseScore4.ini` que o app escreveu e a cópia guardada no navegador |
| Conferir o mixer e o `audiosettings.json` | `audiosettings.mjs` (mostra, compara como dados e reescreve o `audiosettings.json` de um `.mscz`), `compare-mscz.mjs` (compara dois `.mscz` arquivo por arquivo), `mixer-variants.mjs` (cópias de `tests/fixtures/playback/mixer.mscz` com uma opção do mixer cada) e `compare-variants.mjs` (exportação do app real contra a reprodução na web, com controle). `msvc-hash-order.mjs` e `msvc-order-check.mjs`: a ordem em que o app real lista as faixas. Nos passos, `probe-playback.mjs` aceita `save:`, `type:`, `dblclick:`, `soundfont:<arquivo>` (o botão "Add SoundFont") e `drop:<x>,<y>:<arquivo>`, e `PROFILE=<pasta>` guarda o perfil do navegador entre execuções; `make-sine-sf2.mjs` escreve um SoundFont de onda senoidal e `compare-timbre.mjs` compara o timbre de gravações (SoundFonts do usuário, item 1g); e `keys/play-real.ps1` aceita `type:` e teclas `f1` a `f12`, e guarda e restaura também os espaços de trabalho (onde ficam os painéis abertos) |
| Inspecionar o executável | MCP `rea`: abre o `.exe` e confere o SHA-256, mas strings, símbolos e descompilação falham, porque nenhum provedor aceita PE aqui. `inspect_wasm_artifact` precisa de WABT, que não está configurado |
| Documentação de bibliotecas (Verovio, Vite, Playwright...) | MCP `context7` |
| Comparar teclas e salvamento na versão WebAssembly | `tools/engine-probe/keys/`: `run-real.ps1` (app real), `run-web.mjs` (Chrome), `compare.mjs` (compara os `.mscz`; `--all` compara todos os de uma pasta) e `check-save.mjs` (caminhos de salvar e menus). Use o Chrome real: o navegador sem interface do Playwright não cola |
| Abrir formatos e usar os seletores de arquivo do navegador | `keys/real-open-formats.ps1` (o app real converte cada arquivo de `tests/fixtures/open-formats/` com `-o`), `keys/open-formats.mjs` (a web abre e salva cada um), `keys/picker-options.mjs` (o que a página pede aos seletores do Chrome, e o gesto do usuário), `keys/real-picker.mjs` com `keys/picker-real.ps1` (os diálogos nativos do Windows, digitando o caminho; precisa da tela desbloqueada e toma o teclado) |
| Conferir o menu File (item 2b) | `keys/file-menu.mjs`: New, Open recent (também depois de recarregar, com um perfil em disco), Close e Quit com as três respostas da pergunta, Project properties, Parts…, as abas novas e Clear list. As posições dos itens do menu estão no começo do script |
| Conferir File > Export (item 2c) | `keys/real-export-formats.ps1` (o app real exporta cada partitura para cada formato com `-o`; Braille não sai pelo `-o`, só pelo diálogo, com `play-real.ps1`), `keys/export-formats.mjs` (a web exporta pelo próprio diálogo, com os seletores trocados; também partes, cancelar, a pergunta "File already exists" e um formato de áudio) e `keys/compare-exports.mjs` (compara por formato: byte a byte, linha a linha sem datas e ids aleatórios, pixels, conjuntos de linhas do SVG, páginas e fontes do PDF). No app real, pelo teclado: `alt+f`, `e` abre o diálogo; as posições da lista de formatos e dos botões estão nos passos usados em `docs/EVIDENCE.md` |
| Conferir File > Export de áudio (item 2c2) | `keys/real-export-formats.ps1 -suffixes mp3,wav,ogg,flac,aac` (o app real), `keys/export-audio.mjs` (a web, pelo diálogo; também partes, `CANCEL_SCORE=<partitura longa>` para o Cancel do diálogo de progresso, `MP3_SETTINGS=1` para 48 kHz e 320 kBit/s, `GPU=1` e `HEADED=1`) e `keys/compare-audio-exports.mjs` (cabeçalhos de cada formato e o som decodificado pelo Chrome, amostra por amostra). O log do motor de áudio vai para o console do worklet; para vê-lo na página, defina `print` no objeto `MuseAudio` de `distr/audio_worklet_processor.js` (só na cópia servida) |
| Conferir File > Print (item 2d) | `keys/real-print.ps1` (o app real imprime cada partitura em "Microsoft Print to PDF" pelo diálogo do Windows; para se a impressora padrão for outra), `keys/print.mjs` (o Chrome com janela e `--kiosk-printing`, destino "Save as PDF" no perfil: grava o que imprimiria, sem diálogo; também o menu, Ctrl+P, sem partitura e sem leitor de PDF), `keys/print-dialog.mjs` com `keys/os-keys.ps1` (o diálogo de impressão real do Chrome, fechado com Esc pelas teclas do sistema) e `keys/compare-print.mjs` (páginas, tamanhos e desenho pelo pdf.js: `npm install --prefix .cache/pdfjs pdfjs-dist@4.10.38`). `play-real.ps1` agora aceita `text:` (qualquer texto, como um caminho), `screen:` (a tela inteira) e `-allow`/`-allowTitle` (janelas de outro processo, como o diálogo de impressão do Windows 11, que é do explorer). Nunca rode com uma impressora de verdade como padrão |
| Conferir o básico do editor (item 5) | `keys/web-session.mjs <pasta>` deixa uma página aberta no Chrome e roda os passos escritos em `<pasta>/cmd.txt` (os mesmos de `probe-playback.mjs`, mais `rclick:`, `drag:`, `open:` e `eval:`), para explorar um fluxo longo aos poucos; com um arquivo de passos como segundo argumento, roda-o uma vez e termina. `play-real.ps1 none` abre o app real sem partitura (a Home, depois `key:ctrl+n`) e `-ini` acrescenta linhas ao `MuseScore4.ini` só naquela execução (`[project]`, `shouldAskSaveLocationType=false`, `lastUsedSaveLocationType=1`: o primeiro salvamento vai direto para o diálogo do Windows). Os passos dos dois apps estão em `keys/editor/` (coordenadas da web em 1600×1000 e da janela do app real maximizada; os da web abrem a partitura sozinhos desde o 5b), e os arquivos salvos pelo app real em `tests/fixtures/editor/`. Os dois aceitam `sclick:<x>,<y>` (Shift+clique, para uma seleção). `keys/os-shortcuts.mjs` aperta os atalhos pelo teclado do sistema, no Chrome com janela, e diz quais chegam ao app (toma o teclado por um minuto) |
| Medir carregamento, memória e teclas na versão WebAssembly | `tools/engine-probe/measure-load.mjs` (rede e processador limitados; `--warm` mede a segunda visita com um perfil em disco; também segue a fonte de som e lê a memória do motor de áudio dentro do worklet; `--block-sound` recusa a fonte, `--no-gesture` não clica nem tecla), `summarize-load.mjs` (tabela), `probe-late-sound.mjs` (segura a fonte de som por `--delay` ms e toca antes e depois de ela chegar) e `probe-touch.mjs` (tela de celular emulada). O antivírus deste computador injeta um script nas páginas http; ver a seção 8 de `docs/EVIDENCE.md` |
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

**O alvo web não dá paridade sozinho.** Ainda faltam, entre outros: painéis encaixáveis, acessibilidade, MIDI, espaços de trabalho, plugins e boa parte da reprodução (o som em si já funciona desde o item 1a), além de vários itens de menu.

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

- **MuseSounds e Muse Sampler:** bibliotecas de som de terceiros, com licença própria. *Investigado em 2026-11-05 (item 1d), aguardando o usuário:* o app real carrega o Muse Sampler como uma biblioteca nativa fechada da Muse Group (`MuseSamplerCoreLib`), e os sons vêm em pacotes instalados pelo Muse Hub. Não há versão para navegador, e o código não é aberto. Neste computador o app real também não tem Muse Sounds instalados, então os dois mostram só o MuseScore Basic, e o perfil "MuseSounds" fica cinza no Playback setup dos dois. **Aceito como exceção pelo usuário em 2026-11-05.**
- **Plugins VST:** um navegador não carrega plugins nativos. *Investigado em 2026-11-05:* não há pasta VST3 neste computador; o padrão do navegador para plugins de áudio é o Web Audio Modules (WAM), que não carrega VST. **Aceito como exceção pelo usuário em 2026-11-05, sem suporte a WAM no lugar.** As fontes de som do usuário (`.sf2`/`.sf3`, item 1g) continuam no trabalho normal de paridade.
- **Muse Hub, conta e publicação online:** dependem de serviços de terceiros.
- **Atualizador e janelas nativas:** não se aplicam a um site da mesma forma.
- **Nome e marca:** o projeto é independente e não pode se passar pelo MuseScore. Função igual não inclui usar a marca.

## Estado

Atualizado em 2026-11-06, depois do item 5b.

- **Básico do editor (itens 5a e 5b, 2026-11-06):** o fluxo de um músico funciona inteiro na web, do assistente às partes. O assistente, as mudanças de instrumentos e as notas, dinâmicas e articulações (pelo teclado, pelas paletas e pelo Properties) dão o mesmo `.mscx` que o app real com os mesmos cliques. Faltam comparar letra, cifras e textos (5c) e partes (5d); a barra de status não existe na web (5e); plurais em inglês e a ordem dos botões diferem (5f).

- **Feito:** Find / Go to, abrir e salvar MusicXML, parte das paletas, instrumentos, modelos, entrada de notas básica e quiálteras na entrada de notas (Ctrl+2 a Ctrl+9: 25 de 25 cenários iguais ao app real; detalhes em `docs/EVIDENCE.md`, seção 5).
- **Fase 0:** concluída. As duas versões abrem a mesma partitura no navegador, e o código em `src/` não mudou.
- **Versão WebAssembly:** salva, e os menus e os atalhos de desfazer, refazer, copiar, recortar, colar, excluir e `Esc` funcionam. Com as mesmas teclas, o `.mscx` salvo é igual ao do app real em 14 de 14 cenários. Só o Chrome foi testado. As diferenças e o que não foi testado estão em `docs/EVIDENCE.md`, seção 8.
- **Som da versão WebAssembly (2026-11-05):** toca do início, de uma nota ou de uma seleção, pausa, volta ao início, segue um clique numa nota durante a reprodução e toca a nota ao editar, como no app real. O som bate com a exportação de áudio do app real em 4 partituras, incluindo repetições, mudanças de andamento e bateria, e o cursor anda no mesmo tempo que o da reprodução ao vivo dele. Desde o item 1c, também o loop, os marcadores de loop, o metrônomo, a contagem inicial, as opções de repetições e cifras e a velocidade se comportam como no app real; desde o item 1f, essas opções e as outras configurações do `MuseScore4.ini` ficam guardadas depois de recarregar a página. Desde o item 1d, o mixer e o Playback setup também, e o `audiosettings.json` salvo é igual ao do app real. Desde o item 1e, a fonte de som só é baixada no primeiro clique ou tecla, fica guardada para as próximas visitas e não ocupa mais a memória do app. Desde o item 1g, o usuário pode adicionar os próprios SoundFonts (`.sf2`, `.sf3`), que ficam guardados no navegador e tocam como no app real. Muse Sounds e VST são exceções aceitas pelo usuário.
- **Carregamento da versão WebAssembly (simulado, 2026-11-05):** download de 21,8 MB com Brotli. O app fica pronto em 38,5 s com 4G rápida e processador 4× mais lento, em 142 s com 4G lenta, e em 13 s na segunda visita (antes: 120 s sem compressão e 49 s com gzip). Teclas em cerca de 130 ms (4×) e 250 ms (6×). Memória do WebAssembly de 157 MB, ou 325 MB com uma partitura de 119 páginas; o motor de áudio usa mais 226 MB depois de ler a fonte de som. A fonte (51,3 MB) é baixada à parte, no primeiro clique ou tecla, e na segunda visita vem do Cache Storage. Na tela de celular emulada, a interface de computador fica apertada, mas o toque funciona. Nenhum aparelho real foi testado.
- **Arquivos da versão WebAssembly (2026-11-06, itens 2a e 2b):** abre todos os formatos do diálogo Open do app real, menos as pastas `.mscx`, e o que salva depois é igual à conversão do app real em 19 de 19 arquivos de teste. Desde o item 2b, o menu File tem New, Open recent (guardado entre visitas), Close, Project properties, Parts… e Quit. Desde o item 2c, File > Export grava PDF, PNG, SVG, MIDI, MusicXML, Braille, MEI, MNX e LRC no computador do usuário, iguais aos do app real menos a largura do texto. Desde o item 2c2, também MP3, WAV, OGG, FLAC e AAC, iguais à exportação do app real no tamanho em amostras e no som; falta o MP4. Desde o item 2d, File > Print imprime pelo diálogo do navegador, com as mesmas páginas e o mesmo desenho da impressão do app real. Os diálogos nativos do navegador ainda não foram usados de verdade; a janela do app real foi usada no 2c.
- **Testes:** 254 de unidade (1 pulado) e 32 de navegador passando em 2026-11-06, depois do item 5b, que não mudou o app; nele, os três fluxos de notas, dinâmicas e articulações dão o `.mscx` do app real (`compare.mjs --all`, 3 de 3). Depois do item 5a, também sem mudar o app; nele, o assistente e os instrumentos da web dão o `.mscx` do app real (`compare.mjs --all` contra `tests/fixtures/editor/`) e `os-shortcuts.mjs` 18 de 21 (Ctrl+T, F9 e F7 não chegam). Depois do item 2d, com `print.mjs` 28 de 28, `print-dialog.mjs` 3 de 3, `file-menu.mjs` 33 de 33 (Quit desceu no menu) e `check-save.mjs` 33 de 33. Antes, 249 de unidade (1 pulado) e 32 de navegador depois do item 2c2, com `export-audio.mjs` 25 de 26 (o que falhou foi um clique perdido no menu, no teste) e depois 5 de 5 (partes e Cancel) e `export-formats.mjs` 53 de 54 (o que falhou era a conferência antiga de que o áudio "não está disponível", trocada; 18 de 18 em `parts.mscz`). Depois do item 2c: 247 de unidade e 32 de navegador; `export-formats.mjs` 53 de 53, `file-menu.mjs` 33 de 33, `check-save.mjs` 33 de 33, `picker-options.mjs` 11 de 11, e `real-picker.mjs` (diálogos nativos do Windows, com a tela desbloqueada) 7 de 8: o Ctrl+S sobre um `.mscz` aberto pelo diálogo real não chegou a gravar, provavelmente porque o Chrome pede permissão (ver `docs/EVIDENCE.md`, "File > Export"). Depois do item 2b: `file-menu.mjs` 33 de 33, `check-save.mjs` 33 de 33, `picker-options.mjs` 11 de 11, e os 14 cenários de teclas com o `.mscx` igual ao do app real. Depois da fonte de som (item 1e): `check-save.mjs` 33 de 33, os 14 cenários de teclas com o `.mscx` igual ao do app real e o `audiosettings.json` igual em 13 de 14, e o som de `rich-fixture` igual à exportação do app real (0,06 dB).
- **Ações:** o total marcado está no topo de `docs/parity-actions.md`.
- **Tamanho real:** isto é trabalho para muitas sessões. A gravura, a reprodução e os formatos de arquivo são projetos grandes por si só.
