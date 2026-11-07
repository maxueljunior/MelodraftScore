# Plano do básico e da versão leve

Conversa com o dono do projeto em 2026-11-06. As estimativas são aproximadas e dependem do ritmo dos agentes e das pausas pelo limite de uso.

## O que é o básico

Um músico precisa conseguir:

- criar uma partitura escolhendo os instrumentos, e adicionar e trocar instrumentos depois;
- escrever as notas e definir título, compositor, armadura, fórmula de compasso e andamento;
- pôr dinâmicas, articulações, letra e cifras, com as paletas e o inspetor;
- gerar as partes de cada músico;
- ouvir a partitura;
- abrir e salvar no computador;
- exportar (PDF, MIDI, MusicXML, áudio) e **imprimir**;
- compartilhar com outro músico. Mandar o arquivo já funciona. Um link que abre a partitura precisa de um servidor (1 a 2 semanas, para depois). Editar junto ao mesmo tempo levaria meses e fica fora.

## Ordem decidida para a versão WebAssembly

1. 2c2. Exportar áudio (em andamento em 2026-11-06).
2. 2d. Imprimir (feito em 2026-11-06).
3. Conferir o básico do editor contra o app real e corrigir o que quebrar (em andamento: dividido em 5a a 5f em `docs/PARIDADE.md`; o 5a, com o levantamento, o assistente e os instrumentos, e o 5b, com notas, dinâmicas e articulações, foram feitos em 2026-11-06 sem nada quebrado; o 5c, com letra, cifras e textos, também em 2026-11-06, corrigiu Shift com símbolo (Shift+-, Shift+, Shift+., Shift+;), a mudança de instrumento e o menu Add; o 5d, com as partes, também em 2026-11-06, corrigiu a ordem das faixas no `audiosettings.json` de cada parte).
4. Item 3 de `docs/PARIDADE.md`: preparar o site para publicar. A publicação depende do usuário: hospedagem, a licença GPLv3 do MuseScore (o código tem de ficar disponível) e um nome próprio, sem a marca MuseScore.

Pedido do usuário em 2026-11-06: depois de conferir o básico do editor (passo 3), um agente avalia como fica a usabilidade da versão WebAssembly no celular e no tablet. A avaliação é feita no Chrome deste computador, simulando os aparelhos: tela, toque, processador mais lento e limite de memória. **Sem passar nenhuma tarefa ao usuário.** O resultado é uma opinião sobre a usabilidade (o que funciona com toque, o que fica pequeno demais, o que depende de teclado, mouse ou botão direito, se a memória cabe), não uma lista de afazeres para ele. O teste em aparelhos de verdade (item 4 de `docs/PARIDADE.md`) continua no fim.

Os outros subitens do item 2 (MP4, Preferences, View, pastas `.mscx`, Home) continuam no plano, depois disso. A estimativa é de cerca de **uma semana** para o básico na versão WebAssembly.

## Versão com Verovio, depois

Decisão: terminar o básico na versão WebAssembly primeiro, validar com músicos e no celular, e só então decidir se vale investir na versão com Verovio, a versão leve.

Usar a versão WebAssembly como referência adianta em parte:

- **Adianta os testes.** As duas versões rodam no mesmo navegador e podem ser comparadas de forma automática, sem depender da janela do app no Windows.
- **Adianta as peças que dá para aproveitar:** o motor de áudio, a fonte de som e os importadores e exportadores.
- **Não adianta o editor em si.** Entrada de notas, paletas e inspetor têm de ser escritos do mesmo jeito.

Estimativa para o básico com Verovio: **2 a 3 meses** (seriam 2 a 4 sem a versão WebAssembly).

| Parte | Tempo |
|---|---|
| Entrada e edição de notas (vozes, acordes, quiálteras, ligaduras, copiar e colar, desfazer) | 3 a 5 semanas |
| Paletas e inspetor no básico | 2 a 3 semanas |
| Instrumentos, partes, título, armadura, compasso, andamento | 1 a 2 semanas |
| Abrir e salvar `.mscz` (o Verovio não lê nem grava; usar o motor WebAssembly só nessa hora, ou um conversor) | 1 a 2 semanas |
| Exportar PDF, MIDI e MusicXML | cerca de 1 semana |
| Ouvir (reaproveitando o motor de áudio) | 3 a 5 dias |
| Imprimir | 2 a 3 dias |

O que pesa na decisão:

- **A página desenhada não vai ficar igual à do MuseScore.** O Verovio tem o próprio motor de gravura: espaçamento, ligaduras e quebras de sistema saem diferentes. Os arquivos podem ser compatíveis, mas o desenho não.
- **A vantagem é ser leve.** Ela abriria em poucos segundos, até no celular. A versão WebAssembly leva cerca de 40 s em 4G e usa cerca de 700 MB de memória.
