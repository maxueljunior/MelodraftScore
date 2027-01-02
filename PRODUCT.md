# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Landing page: Astro, saída estática, em `landing/` (sugerido pelo usuário e confirmado em 2026-11-14). O app que ela abre é a versão leve (decisão do usuário em 2026-12-15): o motor do MuseScore Studio 4.7.6 em WebAssembly, sem o Qt, com a interface do Melodraft em `leve/` (ver "Light Version"). O protótipo com o Qt (`tools/engine-probe/`) continua, mas a landing não fala dele.

## Users

Usuário principal (confirmado em 2026-11-14): quem não pode instalar um programa. Estudantes, professores e músicos em Chromebook, computador da escola ou do trabalho, tablet ou celular, que precisam de um editor de partituras completo que abra só com o navegador.

Público mundial, não só brasileiro.

## Product Purpose

O Melodraft é um editor de partituras que roda inteiro no navegador, grátis e sem cadastro. (Só quem quer publicar o próprio perfil na Vitrine, `vitrine.melodraft.com`, cria uma conta, e só para isso: `docs/VITRINE.md`.) Existe para que quem não pode instalar o MuseScore Studio tenha as mesmas funções em uma página. O objetivo do projeto é ter todas as funções do MuseScore Studio 4.7.6, iguais, na web.

Sucesso da landing page: o visitante entende o que é, confia e abre o app.

## Positioning

Não é um editor online simplificado: a notação e o som são os do próprio código do MuseScore Studio rodando na página, com a mesma gravura e os mesmos arquivos, numa interface feita para computador, tablet e celular, sem instalar nada (confirmado pelo usuário em 2026-11-14; a versão leve, em 2026-12-15).

## Operating Context

- O visitante chega por uma busca, em qualquer país e idioma, em um aparelho onde não pode instalar programas.
- A landing fica em `melodraft.com` (ainda não publicada) e o app em https://app.melodraft.com, o mesmo de https://notavia.pages.dev. A única ação da landing é abrir o app.
- O app trabalha com os arquivos do próprio visitante, abertos e salvos no aparelho dele ou, se ele escolher, no Google Drive ou no OneDrive dele, direto do navegador (L84); a partitura não passa por servidor nosso. Só o Converter arquivo manda a foto, o PDF ou o áudio ao serviço de conversão, que apaga os arquivos ao terminar, e o texto escrito em "Ruim" (com o tipo de arquivo, o conversor e o idioma) vai ao mesmo serviço. Só se a pessoa marcar a opção (L30), o arquivo e a partitura que saiu vão junto, sem o nome dela nem o do arquivo, e são apagados em até 90 dias.

## Capabilities and Constraints

- O que o app faz hoje está em `docs/LEVE.md` e no próprio app. Toda afirmação da landing tem de ser conferida ali antes de ser escrita (o que `docs/PARIDADE.md` diz é do protótipo).
- Não existem no navegador: MuseSounds e Muse Sampler, plugins VST, Muse Hub, SoundFonts do próprio usuário, e as contas do MuseScore.com e do Audio.com (a nuvem deles e publicar).
- IA: só o Converter arquivo usa (redes neurais que leem a foto e o PDF ou ouvem o áudio, no serviço do Melodraft ou no navegador). Erra algumas notas, não compõe, e o que é enviado não treina nenhum modelo. A edição, a gravura e o som não usam IA: o app não é chamado de "app de IA".
- Celular: o aparelho medido de verdade é o iPhone. A landing não promete "qualquer celular".
- Algumas funções dependem do navegador (por exemplo, as pastas do computador só no Chrome e no Edge).
- A primeira visita ao app baixa cerca de 5 MB, e os sons cerca de 11 MB a mais na primeira reprodução (medido em 2026-12-15).
- **Intenção futura, ainda não é fato e não pode ser anunciada como pronta:** um motor próprio, para ter mais desempenho; a versão feita do MuseScore continuaria disponível.

## Brand Commitments

- Nome: Melodraft (decisão do usuário em 2026-12-16; antes, Notavia). Ícone (decisão do usuário em 2026-12-17): a caneta com a nota, `landing/brand/melodraft-icon.svg`: uma caneta-tinteiro na diagonal cujo corpo é a haste de uma colcheia, com a bandeirola no alto, branca sobre o cobalto `#1f3e9e`, escrevendo uma cabeça de nota tangerina `#ff7a33`. A landing, o app leve e as redes usam o mesmo desenho.
- Grátis e de código aberto, sob a GPL-3.0. Sem cadastro e sem plano pago.
- Feito do código do MuseScore Studio 4.7.6 (GPL-3.0). Projeto independente, não afiliado nem endossado pela Muse Group. Isso é dito com clareza, em toda página.
- "MuseScore" aparece só em texto, para dizer a origem: sem logotipo, e sem o nome no título, no domínio ou no nome do produto.
- O código-fonte completo é oferecido no repositório do projeto no GitHub (decisão do usuário em 2026-12-15). O endereço é https://github.com/maxueljunior/MelodraftScore (até 2026-12-16 chamava-se NotaviaScore, e esse endereço leva ao novo).
- Perfis do projeto: @melodraftapp no Instagram, no TikTok e no YouTube (2026-12-17).
- Idiomas da landing: inglês (padrão), português (Brasil), espanhol, francês, alemão, japonês e chinês simplificado.
- Apoio por Pix (decisão do usuário em 2026-12-24): voluntário, de qualquer valor, pedido só em português do Brasil, na landing e no app. Nos outros seis idiomas o apoio é pelo Ko-fi (https://ko-fi.com/melodraft, a partir de US$ 3), só com um link comum; nunca os dois juntos. O texto diz por quê (o servidor do conversor, o domínio e as ferramentas, as horas de trabalho) e não promete "nunca" sobre plano pago nem anúncio: só o que vale hoje.
- Google Analytics só depois de o visitante aceitar os cookies, com uma resposta só para a landing e o app, e nunca com nada da partitura.

## Evidence on Hand

- O app publicado e funcionando, de onde saem capturas e vídeo reais.
- O registro de comparações com o programa original, em `docs/EVIDENCE.md`.
- Uma pessoa que usa e aprova o Melodraft, com material enviado por ela: Álvaro Benfica, do projeto La Folia (L54 e L55, 2026-12-17). A landing diz que ele usa e recomenda o Melodraft (confirmado pelo usuário), sem citação e sem falar de patrocínio.
- Não há depoimentos, número de usuários, clientes, imprensa nem medições de desempenho comparadas: nada disso pode ser inventado.

## Product Principles

1. Dizer só o que é verdade hoje, conferido no app.
2. Dizer de onde vem: MuseScore Studio, GPL, sem afiliação, sempre à vista.
3. Nada entre o visitante e o app: sem cadastro, sem pagamento, sem instalação. A conta da Vitrine nunca é pedida no editor.
4. Na música, igual ao programa original, não uma versão reduzida.
5. Falar com o mundo, na língua de cada um.

## Light Version

Segunda construção do mesmo produto, pedida pelo usuário em 2026-11-15 (plano em `docs/LEVE.md`). O que este arquivo diz do app com Qt vale para o protótipo; esta seção vale para a versão leve.

- **O que é:** o mesmo editor, com as mesmas funções do MuseScore Studio 4.7.6, feito do motor de notação do MuseScore sem o Qt e de uma interface própria, em `leve/`. Menus, nomes e atalhos são os do MuseScore; a aparência e a arrumação são do Melodraft.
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
