---
version: 1
slug: "leve-index-html"
primary_target: "leve/index.html"
related_targets: []
---

# App leve do Notavia: o editor

## Scope

- Alvo: `leve/index.html` e `leve/src/` (a versão leve, `docs/LEVE.md`). Modo: Operate.
- Público: quem não pode instalar um programa, em Chromebook, computador de escola ou de trabalho, tablet e celular; mouse e teclado, e toque.
- Trabalho de quem usa: abrir uma partitura, ver, tocar e exportar (primeira entrega); depois, escrever e editar com todas as funções do MuseScore Studio 4.7.6.
- O que tem de caber: os menus do MuseScore (Arquivo a Ajuda), as áreas Início, Partitura e Publicar, as partituras abertas, tocar e andamento, zoom, desfazer e refazer, a barra de entrada de notas, os painéis (Paletas, Instrumentos, Propriedades, Seleção, Mixer, Teclado de piano, Linha do tempo) e a descrição do que está selecionado.
- Restrições: menus, nomes e atalhos são os do MuseScore; a arrumação e a aparência são do Notavia. O mundo visual é o de `DESIGN.md` (a landing), em modo de uso: ele empresta tipo, cores, densidade e um gesto de assinatura, e nunca a navegação nem os controles. Alvos de toque de 44 px no tablet e no celular. O que ainda não existe aparece desligado.
- Não pode parecer: cópia da tela do Qt, nem a landing vestida de app.

## Direções em escolha (L3a, 2026-11-15)

Três arrumações, tiradas de uma lista de sete pelo sorteio da skill (seed:94dfda9979c729b5; o sorteio rodou sem rede, sem candidatas de fora). Cada uma é uma página estática em `.impeccable/mocks/leve/`:

- **A, Estante** (`direcao-a.html`): a partitura ocupa a tela; uma barra só no alto; os controles ficam embaixo, numa faixa teal com o botão amarelo de tocar atravessando a borda; os painéis são cartões sobre a mesa (no tablet e no celular, uma folha que sobe de baixo). Publicar deixa de ser área e vira Imprimir e Exportar.
- **B, Trilho** (`direcao-b.html`): a mais próxima do MuseScore. Menus numa faixa teal, barra de ferramentas e barra de notas no alto, um trilho de ícones à esquerda que abre um painel por vez, barra de status embaixo. No celular o trilho vira a barra de baixo.
- **C, Lombada** (`direcao-c.html`): as três áreas ficam numa lombada teal à esquerda, com o texto de lado, como na contracapa da landing; os painéis ficam numa coluna à direita; tocar fica numa faixa escura embaixo. No celular a lombada deita no alto.

## Direction contract

Ainda não há: o usuário escolhe a direção. O item L3b grava aqui o contrato da direção escolhida antes de construir.

## Unresolved

- A direção (escolha do usuário).
- Onde os arquivos recentes são guardados em cada navegador.
