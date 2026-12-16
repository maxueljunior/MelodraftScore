---
version: 1
slug: "leve-index-html"
primary_target: "leve/index.html"
related_targets: ["leve/src/style.css","leve/src/main.ts"]
---

# App leve do Melodraft: o editor

## Scope

- Alvo: `leve/index.html` e `leve/src/` (a versão leve, `docs/LEVE.md`). Modo: Operate.
- Público: quem não pode instalar um programa, em Chromebook, computador de escola ou de trabalho, tablet e celular; mouse e teclado, e toque.
- Trabalho de quem usa: abrir uma partitura, ver, tocar e exportar (primeira entrega); depois, escrever e editar com todas as funções do MuseScore Studio 4.7.6.
- O que tem de caber: os menus do MuseScore (Arquivo a Ajuda), as áreas Início, Partitura e Publicar, as partituras abertas, tocar e andamento, zoom, desfazer e refazer, a barra de entrada de notas, os painéis (Paletas, Layout, Propriedades, Filtro de seleção, Mixer, Teclado de piano, Linha do tempo) e a descrição do que está selecionado.
- Restrições: menus, nomes e atalhos são os do MuseScore; a arrumação e a aparência são do Melodraft. O mundo visual é o de `DESIGN.md` (a landing), em modo de uso: ele empresta tipo, cores, densidade e um gesto de assinatura, e nunca a navegação nem os controles. Alvos de toque de 44 px no tablet e no celular. O que ainda não existe aparece desligado.
- Não pode parecer: cópia da tela do Qt, nem a landing vestida de app.

## Direções (L3a, 2026-11-15)

Três arrumações em `.impeccable/mocks/leve/` (seed:94dfda9979c729b5): A, Estante; **B, Trilho (escolhida pelo usuário em 2026-11-16)**; C, Lombada. A e C ficam só como registro.

## Direction contract

- THESIS: o editor de partituras de sempre, arrumado como o MuseScore (menus, barras, painéis encaixados, status), impresso nas duas tintas da capa: o app se reconhece pela faixa cobalto e pelo tangerina de tocar, não por um layout novo. Recusa o editor web genérico de cartões cinza e barra lateral de ícones mudos.
- OWN-WORLD: faixa de menus cobalto (`jacket`, texto branco, focos tangerina; paleta "Cobalto e tangerina" desde o L3l), barras em `card`, mesa em `paper`, partitura em branco com sombra macia de papel sobre papel; regras pretas de 1 px entre as faixas; cantos retos; Archivo em uso (13 px no computador, 15 px no toque; nomes de painel 800 a 84% de largura; rótulos espaçados 110%); um botão redondo tangerina (tocar) e um tangerina retangular (abrir) por tela; ícones de traço 1,6.
- STORY: quem abre vê onde está cada coisa do MuseScore, abre um arquivo, lê a partitura e entende pelo desligado o que ainda vem.
- FIRST VIEWPORT: computador: menus cobalto 40 px; barra de 48 px com áreas, abas, transporte centrado com o tocar tangerina, desfazer, imprimir, Exportar; barra de notas 44 px; trilho de 80 px com nome sob o ícone; painel de 300 px; mesa com as páginas lado a lado; status de 30 px com zoom. Tablet: o painel abre por cima; menus viram "Menu"; abas viram o título com seta. Celular: trilho embaixo, status some. Início: título PARTITURAS condensado, busca, Nova partitura, Abrir outra… tangerina, tabela de recentes com miniatura, área de soltar.
- FORM: B, Trilho, a segunda de sete na ordem; seed:94dfda9979c729b5.
- FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- Os recentes ficam no IndexedDB do navegador (decisão do L3b): somem se o usuário limpar os dados do site.
