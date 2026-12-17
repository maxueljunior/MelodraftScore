---
version: 1
slug: "landing-src-pages-locale-index-astro"
primary_target: "landing/src/pages/[...locale]/index.astro"
related_targets: []
---

# Landing do Melodraft: página principal

## Scope

- Rota: `landing/src/pages/[...locale]/index.astro`. As páginas `open-source` e `privacy` herdam este mundo. Modo: Persuade.
- Público: quem não pode instalar um programa (Chromebook, computador da escola ou do trabalho, tablet, celular), no mundo todo, vindo de uma busca.
- Trabalho do visitante: entender o que é, confiar e abrir o app. Ação única: abrir o app (`PUBLIC_APP_URL`).
- Prova (tarefa L4): uma captura e um vídeo curto do app real com uma partitura aberta, para o envelope interno; um trecho de gravura real do app, bem grande, para imprimir em cobalto-escuro na capa. Nada de depoimento, número ou comparação.
- Restrições: as de `docs/LANDING.md` (texto obrigatório sobre grátis, MuseScore e GPL; sete idiomas; sem redirecionar por idioma).
- Não pode parecer: startup genérica, cópia do MuseScore, site escolar ou infantil, site antigo de software livre.
- Escolha do usuário em 2026-11-14, na página de decisão: o cartão "A capa do disco", sem orientação extra. O esboço escolhido é `.impeccable/mocks/decision/assigned.html`: é a composição que a construção segue e a referência da revisão final. Caminho code-led (não há gerador de imagens).

## Direction contract

THESIS: A página é a capa de um LP impressa em duas tintas, e o app de verdade sai de dentro dela, no envelope interno. Recusa o arranjo de sempre da categoria: título centralizado, dois botões, captura em moldura de navegador e fileira de cartões iguais.

OWN-WORLD: Cartão de capa em cobalto chapado (#1f3e9e), tinta preta (#0d1120) e gravura real impressa em cobalto-escuro (#19338a); envelope interno em papel claro (#eeeae0); um único adesivo tangerina (#ff7a33), que é sempre a ação principal. Uma só família de tipos, uma grotesca de largura variável (Archivo): preta e condensada nos títulos, larga e espaçada nas legendas; até o texto legal é composto nela. Peças: faixa de catálogo ("MLD 4.7.6"), adesivo redondo inclinado, entalhe de polegar na borda de abertura, aviso de compatibilidade, lista de faixas em Lado A e Lado B, texto de contracapa. O layout segue a construção da capa (borda de abertura, lombada, verso), não uma grade de página; não há página neutra em volta.

STORY: O visitante entende que é um editor de partituras completo rodando em uma aba do navegador. Acredita, porque vê o app real saindo da capa e lê, na própria capa, de onde ele vem. E abre o app pelo adesivo, sabendo que é grátis, sem cadastro, e que funciona em computador, tablet e celular.

FIRST VIEWPORT: Em 1440 × 900, a capa ocupa os 59% da esquerda, de alto a baixo, com sombra sobre o envelope e o entalhe de polegar na borda direita. Na capa: ícone e "MELODRAFT" espaçado no alto, com "MLD 4.7.6 · FREE EDITION" à direita; "Melo / draft" em duas linhas pretas de cerca de 360 px, sobre uma pauta enorme em cobalto-escuro; a frase de uma linha em branco, a 38 px; a nota de origem e licença no pé. À direita, o envelope: menu no alto, a captura do app real (800 × 520) meio coberta pela capa e, abaixo, "Plays on desktop, tablet and phone. / Phones: tested on an iPhone." O adesivo tangerina de 220 px atravessa a borda da capa embaixo e é o botão principal ("OPEN MELODRAFT →", "free · no sign-up"). Interação principal, "puxar o envelope": ao rolar ou ao apontar para o entalhe, o envelope sai da capa e o app aparece inteiro, com o vídeo real tocando. Movimento: tudo desliza como cartão sobre papel, com peso, atrito e assentamento, nunca em linha reta nem com quique; com `prefers-reduced-motion`, o envelope já aparece puxado.

FORM: Capa de LP em duas tintas (anos 50 e 60), a 6ª de 7 na lista ordenada; seed:fbf244944ba2a4d7. Abaixo da primeira tela, a página é a contracapa do mesmo disco: Lado A e Lado B listam o que o app faz, e o texto de contracapa diz de onde ele vem, que é grátis e qual é a licença. Em telas estreitas, a capa fica em cima e o envelope sai por baixo.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

Nada em aberto. Resolvido desde a L2:

- Quem usa e aprova (L54 e L55, pedidos do usuário em 2026-12-17; o sentido não é patrocínio): logo depois da primeira tela, que não muda, uma seção própria com uma capa dupla em cobalto por pessoa, aberta sobre o papel. O recorte redondo da folha esquerda mostra o disco com a logo dele no lugar do rótulo; a direita diz quem ele é, que usa e recomenda o Melodraft e onde achá-lo, com o símbolo de cada rede ao lado do nome. É a única imagem da página além do app, e a logo fica nas cores dela. O primeiro é o Álvaro Benfica (La Folia); o número de seguidores no texto é o dele, informado por ele, e não uma prova do Melodraft.
- O app no envelope são três janelas (L43, decisão do usuário em 2026-12-15): a do tamanho de um computador ocupa o quadro de 800 × 520, e a de um tablet e a de um celular ficam sobre ela, à direita, onde a capa não as cobre em repouso, cada uma numa borda lisa de tinta, sem marca. O vídeo mostra as três tocando juntas os quatro primeiros compassos; até 600 px de largura, um segundo corte da mesma gravação leva a câmera de uma à outra, para a partitura continuar legível. São janelas de navegador, não aparelhos: nenhum texto diz o contrário.
- A landing é a da versão leve (L42, decisão do usuário em 2026-12-15). O adesivo abre a versão leve em qualquer aparelho, e o aviso ao lado diz computador, tablet e celular; a segunda linha diz o celular em que ele foi testado de verdade, um iPhone (era "Abrir com aviso", com "no celular ainda não"). A frase da capa deixa de dizer "de mesa": a notação e o som são os do MuseScore Studio, a interface é do Melodraft. A linha da versão mais otimizada saiu, porque a versão otimizada é esta. O desenho não muda.
- A Archivo é servida pela própria landing (`@fontsource-variable/archivo`), sem serviço externo (L5).
- "A frase de uma linha" (L25, achado da auditoria L24): quer dizer uma frase só, não uma linha de texto. Da L5 à L41 ela saiu em duas linhas equilibradas em 1440; a frase da L42 ("A full score editor, in a browser tab.") é mais curta e cabe em uma, e as traduções mais longas continuam em duas (`text-wrap: balance` em 560 de desenho, a 38 px); o `DESIGN.md` (Tagline) diz o mesmo. Nada muda no desenho.
- A paleta (L29): por escolha do usuário em 2026-11-17, "Cobalto e tangerina" substitui o teal e o amarelo do contrato: capa #1f3e9e, gravura #19338a, capa escura #142a70, tinta #0d1120, tinta suave #3c4256, papel #eeeae0, cartão #f7f5ee, texto suave na capa #d2dbf4, adesivo #ff7a33 com aro #ec6420. Só as cores mudam: o mundo da capa de disco, o desenho e o texto ficam. O "Melo / draft" em tinta sobre a capa fica a 2,0:1 (era 2,99:1), decorativo e `aria-hidden` como antes. O ícone do app (`tools/engine-probe/site/icon.svg`) fica como está até o app ganhar a paleta; os ícones desenhados na landing seguem a cor da capa.
- O nome e o ícone (L46, decisões do usuário em 2026-12-16): Notavia passa a Melodraft em todo o contrato. Na capa, "Nota / via" vira "Melo / draft", no mesmo corpo e em duas linhas quase iguais; a faixa de catálogo passa de "NTV 4.7.6" a "MLD 4.7.6"; o ícone é o M de duas notas (`landing/brand/melodraft-icon.svg`), com a cabeça da nota da direita em tangerina, a terceira peça impressa nessa cor que não é um controle (com a faixa obi e o cursor de reprodução). O app, as capturas e o clipe mostram o nome antigo até a L47 e a regravação.
- O ícone novo (L59, decisão do usuário em 2026-12-17): no lugar do M de duas notas, a caneta com a nota (`landing/brand/melodraft-icon.svg`), uma caneta-tinteiro cujo corpo é a haste de uma colcheia, escrevendo uma cabeça de nota tangerina, que segue como a terceira peça nessa cor que não é um controle. No rótulo do disco ela fica acima e à esquerda do furo central, que nunca cai sobre a pena. O resto da capa não muda.
