---
version: 1
slug: "landing-src-pages-locale-index-astro"
primary_target: "landing/src/pages/[...locale]/index.astro"
related_targets: []
---

# Landing do Notavia: página principal

## Scope

- Rota: `landing/src/pages/[...locale]/index.astro`. As páginas `open-source` e `privacy` herdam este mundo. Modo: Persuade.
- Público: quem não pode instalar um programa (Chromebook, computador da escola ou do trabalho, tablet), no mundo todo, vindo de uma busca.
- Trabalho do visitante: entender o que é, confiar e abrir o app. Ação única: abrir o app (`PUBLIC_APP_URL`).
- Prova (tarefa L4): uma captura e um vídeo curto do app real com uma partitura aberta, para o envelope interno; um trecho de gravura real do app, bem grande, para imprimir em cobalto-escuro na capa. Nada de depoimento, número ou comparação.
- Restrições: as de `docs/LANDING.md` (texto obrigatório sobre grátis, MuseScore e GPL; sete idiomas; sem redirecionar por idioma).
- Não pode parecer: startup genérica, cópia do MuseScore, site escolar ou infantil, site antigo de software livre.
- Escolha do usuário em 2026-11-14, na página de decisão: o cartão "A capa do disco", sem orientação extra. O esboço escolhido é `.impeccable/mocks/decision/assigned.html`: é a composição que a construção segue e a referência da revisão final. Caminho code-led (não há gerador de imagens).

## Direction contract

THESIS: A página é a capa de um LP impressa em duas tintas, e o app de verdade sai de dentro dela, no envelope interno. Recusa o arranjo de sempre da categoria: título centralizado, dois botões, captura em moldura de navegador e fileira de cartões iguais.

OWN-WORLD: Cartão de capa em cobalto chapado (#1f3e9e), tinta preta (#0d1120) e gravura real impressa em cobalto-escuro (#19338a); envelope interno em papel claro (#eeeae0); um único adesivo tangerina (#ff7a33), que é sempre a ação principal. Uma só família de tipos, uma grotesca de largura variável (Archivo): preta e condensada nos títulos, larga e espaçada nas legendas; até o texto legal é composto nela. Peças: faixa de catálogo ("NTV 4.7.6"), adesivo redondo inclinado, entalhe de polegar na borda de abertura, aviso de compatibilidade, lista de faixas em Lado A e Lado B, texto de contracapa. O layout segue a construção da capa (borda de abertura, lombada, verso), não uma grade de página; não há página neutra em volta.

STORY: O visitante entende que é o editor de partituras de mesa rodando em uma aba do navegador. Acredita, porque vê o app real saindo da capa e lê, na própria capa, de onde ele vem. E abre o app pelo adesivo, sabendo que é grátis, sem cadastro, e que funciona em computador e tablet (no celular ainda não).

FIRST VIEWPORT: Em 1440 × 900, a capa ocupa os 59% da esquerda, de alto a baixo, com sombra sobre o envelope e o entalhe de polegar na borda direita. Na capa: ícone e "NOTAVIA" espaçado no alto, com "NTV 4.7.6 · FREE EDITION" à direita; "Nota / via" em duas linhas pretas de cerca de 360 px, sobre uma pauta enorme em cobalto-escuro; a frase de uma linha em branco, a 38 px; a nota de origem e licença no pé. À direita, o envelope: menu no alto, a captura do app real (800 × 520) meio coberta pela capa e, abaixo, "Plays on desktop and tablet. / Phones: not yet." O adesivo tangerina de 220 px atravessa a borda da capa embaixo e é o botão principal ("OPEN NOTAVIA →", "free · no sign-up"). Interação principal, "puxar o envelope": ao rolar ou ao apontar para o entalhe, o envelope sai da capa e o app aparece inteiro, com o vídeo real tocando. Movimento: tudo desliza como cartão sobre papel, com peso, atrito e assentamento, nunca em linha reta nem com quique; com `prefers-reduced-motion`, o envelope já aparece puxado.

FORM: Capa de LP em duas tintas (anos 50 e 60), a 6ª de 7 na lista ordenada; seed:fbf244944ba2a4d7. Abaixo da primeira tela, a página é a contracapa do mesmo disco: Lado A e Lado B listam o que o app faz, e o texto de contracapa diz de onde ele vem, que é grátis e qual é a licença. Em telas estreitas, a capa fica em cima e o envelope sai por baixo.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

Nada em aberto. Resolvido desde a L2:

- O adesivo no celular: "Abrir com aviso" (resposta do usuário na L5). O adesivo abre o app também no celular, e logo abaixo fica a frase de que o app funciona em computador e tablet e no celular ainda não.
- "Funciona em tablet": conferido na L5 contra o item 4f da seção "Estado" de `docs/PARIDADE.md` (por simulação de toque, não num iPad de verdade).
- A linha da versão mais otimizada está abaixo da primeira tela, discreta, sem data e sem promessa (L5).
- A Archivo é servida pela própria landing (`@fontsource-variable/archivo`), sem serviço externo (L5).
- "A frase de uma linha" (L25, achado da auditoria L24): quer dizer uma frase só, não uma linha de texto. Desde a L5 ela sai composta em duas linhas equilibradas em 1440 ("The desktop score / editor, in a browser tab.", `text-wrap: balance` em 560 de desenho, a 38 px), e é essa a forma; o `DESIGN.md` (Tagline) diz o mesmo. Nada muda no desenho.
- A paleta (L29): por escolha do usuário em 2026-11-17, "Cobalto e tangerina" substitui o teal e o amarelo do contrato: capa #1f3e9e, gravura #19338a, capa escura #142a70, tinta #0d1120, tinta suave #3c4256, papel #eeeae0, cartão #f7f5ee, texto suave na capa #d2dbf4, adesivo #ff7a33 com aro #ec6420. Só as cores mudam: o mundo da capa de disco, o desenho e o texto ficam. O "Nota / via" em tinta sobre a capa fica a 2,0:1 (era 2,99:1), decorativo e `aria-hidden` como antes. O ícone do app (`tools/engine-probe/site/icon.svg`) fica como está até o app ganhar a paleta; os ícones desenhados na landing seguem a cor da capa.
