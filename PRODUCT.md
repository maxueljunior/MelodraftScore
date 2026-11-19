# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Landing page: Astro, saída estática, em `landing/` (sugerido pelo usuário e confirmado em 2026-11-14). O app em si é o MuseScore Studio 4.7.6 compilado para WebAssembly (Qt), em `tools/engine-probe/`, e a interface dele não é redesenhada: é a do programa original.

## Users

Usuário principal (confirmado em 2026-11-14): quem não pode instalar um programa. Estudantes, professores e músicos em Chromebook, computador da escola ou do trabalho, ou tablet, que precisam de um editor de partituras completo que abra só com o navegador.

Público mundial, não só brasileiro.

## Product Purpose

O Notavia é um editor de partituras que roda inteiro no navegador, grátis e sem cadastro. Existe para que quem não pode instalar o MuseScore Studio tenha as mesmas funções em uma página. O objetivo do projeto é ter todas as funções do MuseScore Studio 4.7.6, iguais, na web.

Sucesso da landing page: o visitante entende o que é, confia e abre o app.

## Positioning

Não é um editor online simplificado: é o próprio código do MuseScore Studio rodando na página, com a mesma gravura e os mesmos arquivos, sem instalar nada (confirmado pelo usuário em 2026-11-14).

## Operating Context

- O visitante chega por uma busca, em qualquer país e idioma, em um aparelho onde não pode instalar programas.
- A landing fica em `notavia.<tld>` e o app em `app.notavia.<tld>`. A única ação da landing é abrir o app.
- O app trabalha com os arquivos do próprio visitante, abertos e salvos no computador dele.

## Capabilities and Constraints

- O que o app faz hoje está em `docs/PARIDADE.md`, seção "Estado". Toda afirmação da landing tem de ser conferida ali antes de ser escrita.
- Não existem no navegador, por decisão registrada: MuseSounds e Muse Sampler, plugins VST, Muse Hub, conta do MuseScore.com e do Audio.com.
- Algumas funções dependem do navegador (por exemplo, as pastas do computador só no Chrome e no Edge).
- A primeira visita ao app baixa cerca de 22 MB.
- **Intenção futura, ainda não é fato e não pode ser anunciada como pronta:** um motor próprio, para ter mais desempenho; a versão feita do MuseScore continuaria disponível.
- **Não decidido:** o domínio; o ID do Google Analytics.

## Brand Commitments

- Nome: Notavia. Ícone: `tools/engine-probe/site/icon.svg` (um N feito de duas notas ligadas, em teal, de `#14b8a6` a `#0f4c5c`; na landing e no app leve, o mesmo N em branco sobre o cobalto `#1f3e9e`, `leve/public/icon.svg`).
- Grátis e de código aberto, sob a GPL-3.0. Sem cadastro e sem plano pago.
- Feito do código do MuseScore Studio 4.7.6 (GPL-3.0). Projeto independente, não afiliado nem endossado pela Muse Group. Isso é dito com clareza, em toda página.
- "MuseScore" aparece só em texto, para dizer a origem: sem logotipo, e sem o nome no título, no domínio ou no nome do produto.
- O código-fonte completo é oferecido em `<app>/source.html`. Não há repositório público ainda.
- Idiomas da landing: inglês (padrão), português (Brasil), espanhol, francês, alemão, japonês e chinês simplificado.
- Google Analytics só depois de o visitante aceitar os cookies.

## Evidence on Hand

- O app publicado e funcionando, de onde saem capturas e vídeo reais.
- O registro de comparações com o programa original, em `docs/EVIDENCE.md`.
- A página do código-fonte e as licenças de terceiros (`source.html`, `THIRD-PARTY-NOTICES.txt`).
- Não há depoimentos, número de usuários, clientes, imprensa nem medições de desempenho comparadas: nada disso pode ser inventado.

## Product Principles

1. Dizer só o que é verdade hoje, conferido no app.
2. Dizer de onde vem: MuseScore Studio, GPL, sem afiliação, sempre à vista.
3. Nada entre o visitante e o app: sem cadastro, sem pagamento, sem instalação.
4. Igual ao programa original, não uma versão reduzida.
5. Falar com o mundo, na língua de cada um.

## Light Version

Segunda construção do mesmo produto, pedida pelo usuário em 2026-11-15 (plano em `docs/LEVE.md`). O que este arquivo diz do app com Qt vale para o protótipo; esta seção vale para a versão leve.

- **O que é:** o mesmo editor, com as mesmas funções do MuseScore Studio 4.7.6, feito do motor de notação do MuseScore sem o Qt e de uma interface própria, em `leve/`. Menus, nomes e atalhos são os do MuseScore; a aparência e a arrumação são do Notavia.
- **Superfície:** tela de uso (um editor), não página de divulgação. As áreas são as do MuseScore: Início, Partitura e Publicar.
- **Quem usa e onde:** o mesmo público (quem não pode instalar um programa), em Chromebook, computador de escola ou de trabalho, tablet e também celular. Mouse e teclado, e toque, desde o começo.
- **O que ela tem de ser:** leve (abre rápido e cabe na memória de um tablet; os números medidos estão em `docs/LEVE.md`, "Estado"); igual ao MuseScore na música (mesma gravura, mesmos arquivos, mesmo resultado de cada ação); clara para quem nunca usou o MuseScore e sem surpresa para quem já usa.
- **Didática, fácil e auto-instrutiva** (pedido do usuário em 2026-11-17; vale para todo trabalho de interface com a impeccable). Quem nunca usou um editor de partituras tem de conseguir abrir, tocar e exportar sem manual nem ajuda de fora. A interface ensina enquanto é usada:
  - todo controle diz o que faz (nome visível ou dica com o nome e o atalho);
  - um estado vazio diz o que fazer em seguida;
  - uma função desligada diz por quê (ainda não existe, ou falta seleção);
  - um erro diz o que aconteceu e como resolver;
  - o que é avançado fica um passo atrás, sem sumir.

  Ensinar não muda a regra 1 de `docs/LEVE.md`: os nomes, os menus e os atalhos continuam os do MuseScore. A explicação vem ao redor deles, nunca no lugar. Também não vale tour obrigatório, janela que interrompe nem dica que volta depois de dispensada, porque quem já usa o MuseScore não pode ser atrasado. Na revisão de cada tela, a pergunta é: alguém que chega pela primeira vez sabe o que fazer aqui, sem perguntar?
- **Primeira entrega:** abrir, ver, tocar e exportar. O resto do editor aparece desligado até existir.
- **Identidade:** a da landing (`DESIGN.md`), em modo de uso: a mesma família de tipos e as mesmas cores, com contenção. O tangerina (o amarelo até o L3l, quando o app passou para a paleta "Cobalto e tangerina" em 2026-11-19) é a ação principal de cada tela (abrir, no início; tocar, na partitura).
- **Direção visual:** a B, "Trilho" (escolha do usuário em 2026-11-16).
- **Não decidido:** onde os arquivos recentes ficam guardados em cada navegador.
