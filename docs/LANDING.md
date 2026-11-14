# Landing page do Notavia

A página de entrada do Notavia, para o Google mostrar a qualquer pessoa no mundo e levar o visitante a abrir o app. Fica em `landing/` e é separada do trabalho de paridade (`docs/PARIDADE.md`, que os agentes da landing **não** leem, salvo a seção "Estado" na tarefa L4).

O trabalho segue por tarefas, com `/landing` (um agente novo por tarefa). Mantenha este arquivo curto: uma linha por tarefa pronta em "Estado".

## Próxima tarefa

**L7** (sozinha): banner de cookies, GA4 com Consent Mode v2 só depois do Aceitar, link no rodapé para mudar a escolha, página `privacy`.

## Decisões do usuário (2026-11-14)

- **Endereço:** landing em `notavia.<tld>`, app em `app.notavia.<tld>`. O app não muda. O domínio ainda não foi informado.
- **Idiomas:** inglês (padrão) + português (Brasil), espanhol, francês, alemão, japonês e chinês simplificado. Traduções do agente, sem revisão de falantes.
- **Indexação:** indexável desde a publicação.
- **Ação principal:** abrir o app, sem cadastro. Sem lista de espera. Tem de ser surpreendente.
- **Analytics:** Google Analytics só depois de o visitante aceitar os cookies.
- **O mais importante:** deixar claro que é grátis e dizer tudo sobre o MuseScore e a GPL, para não dar problema.
- **Design:** tudo pelo impeccable (`.claude/skills/impeccable/SKILL.md`).
- **Mockups antes de tudo:** o impeccable mostra como vai ficar e o usuário decide. Nenhum código da landing é escrito antes de ele escolher (tarefa L2). Não há gerador de imagens aqui (`OPENAI_API_KEY` não está definida) e o usuário escolheu os **esboços em HTML, sem custo extra**: o caminho é o code-led do impeccable, sem mockups em imagem.
- **Stack:** Astro, saída estática.
- **Usuário principal:** quem não pode instalar um programa (Chromebook, computador da escola ou do trabalho, tablet).
- **Diferencial:** o programa de mesa inteiro no navegador, não um editor online simplificado.
- **Futuro, que a landing não anuncia como pronto:** um motor próprio, mais rápido; a versão feita do MuseScore continua disponível.
- **O que a página não pode parecer (L2):** startup genérica; cópia do MuseScore; site escolar ou infantil; site antigo de software livre.
- **A primeira tela (L2):** diz as três coisas juntas: é o programa de verdade, abre agora sem instalar, é grátis. E diz que funciona em computador e tablet, e no celular ainda não (afirmação do usuário: conferir no app na L5).
- **O botão principal no celular (resposta do usuário em 2026-11-14, na L5): "Abrir com aviso".** O adesivo abre o app também no celular, e logo abaixo dele fica a frase de que o app funciona em computador e tablet e no celular ainda não. Sem "enviar o link para mim" e sem "abrir mesmo assim".
- **Versão mais otimizada (L2):** o usuário perguntou se cabe dizer que há uma em andamento. Resposta dada: sim, em uma linha discreta abaixo da primeira tela, como trabalho em andamento, sem data e sem promessa.
- **Contexto longo:** como no `/orquestrar`. Quando a conversa do orquestrador estiver grande, ele termina a tarefa em andamento e pede `/clear` e depois `/landing`.

## Regras fixas

- **Só afirmações verdadeiras.** Nada de depoimento, número de usuários, comparação ou função inventada. O que o app faz hoje está em "Estado" de `docs/PARIDADE.md` (da linha 501 em diante; leia só essa seção).
- **Grátis, MuseScore e GPL** (texto obrigatório, em todas as línguas; o texto da licença sempre em inglês):
  - grátis e de código aberto, sem cadastro, sem plano pago;
  - feito do código do MuseScore Studio 4.7.6, sob a GPL-3.0; o Notavia também é GPL-3.0;
  - projeto independente, não afiliado nem endossado pela Muse Group;
  - o código-fonte completo está em `<app>/source.html` (código, patch, fontes do Qt, `THIRD-PARTY-NOTICES.txt`). Não prometer repositório público enquanto ele não existir;
  - "MuseScore" só em texto, para dizer a origem: sem logotipo, e sem o nome no título, no domínio ou no nome do produto. Dizer que a marca é do seu dono (conferir o titular no site do MuseScore antes de escrever).
- **Impeccable:** rodar `.claude/skills/impeccable/scripts/impeccable.cmd context` uma vez por sessão; ler `reference/craft-floor.md` antes de qualquer edição de interface; nunca copiar o contrato de direção para o código ou para o que vai ao navegador.
- **Marca que já existe:** `tools/engine-probe/site/icon.svg` (o N de duas notas, teal `#14b8a6` → `#0f4c5c`).
- **Variáveis:** `SITE_URL` (endereço da landing), `PUBLIC_APP_URL` (endereço do app, o destino do botão principal), `PUBLIC_GA_ID` (sem ele, nem banner de cookies nem Analytics).
- **Domínio e ID do Analytics ficam para o fim** (decisão do usuário em 2026-11-14: "vamos focar primeiro em fazer tudo"). Nenhuma tarefa de L2 a L10 para por causa deles nem pergunta por eles. Sem as variáveis, o build usa `https://notavia.example` e `https://app.notavia.example`; a L7 é construída e testada com um ID de teste (`G-TEST000000`) passado só no teste. Os valores reais entram na L11.
- **Idiomas no código:** `en` (raiz), `pt-br`, `es`, `fr`, `de`, `ja`, `zh-cn`.
- **Git:** branch `paridade`, sem push. Commit só destes caminhos, um por um no `git add`: `landing/`, `PRODUCT.md`, `DESIGN.md`, `.impeccable/` (o que o impeccable manda versionar), `docs/LANDING.md`, `docs/COOLIFY.md`, `.claude/commands/landing.md`. Há trabalho de paridade pela metade na árvore: nunca `git add -A` nem `git add .`.
- **Máquina:** uma tarefa pesada por vez. Saída de comandos longos vai para arquivo; ler com Read e procurar com Grep, não com pipes no shell.

## Tarefas

**Com o usuário** = o orquestrador conduz na conversa. **Sozinha** = um agente novo.

- **L1, com o usuário. Feita.** `PRODUCT.md` na raiz.
- **L2, com o usuário (trava).** `impeccable.cmd context` e depois `reference/new-work.md`, da seção 2 em diante, modo Persuade, mundo visual novo (a barra cinza do app não é identidade; o ícone e o nome são). As perguntas da seção 2 que `PRODUCT.md` e este arquivo já respondem não se repetem. `concept-seed --scope direction --mode persuade` e seguir o que ele imprime; página de decisão (`serve-question --schema`, `--start`, `--wait`) com um cartão por direção, cada um com o esboço em HTML da primeira tela (`html`), paleta, materiais e risco honesto; o usuário escolhe, orienta ou pede outra mão (comum, mais segura, mais ousada). Sem `visualize.md` e sem rodada de imagens. Gravar o contrato de direção no surface brief (`surface-brief write`), alvo `landing/src/pages/[...locale]/index.astro`. *Conferir:* o brief tem os seis blocos e a referência do sorteio.
- **L3, sozinha.** Astro em `landing/` (`package.json` próprio; versão estável atual, conferida com `npm view astro version` e o Context7). `astro.config.mjs` com `site`, `i18n` (`prefixDefaultLocale: false`) e `@astrojs/sitemap` com o mapa `i18n`; `src/i18n/<locale>.ts` tipado pelo inglês; `src/pages/[...locale]/` com `index`, `open-source` e `privacy`; `src/layouts/Base.astro` com `lang`, título e descrição por idioma, canonical, `hreflang` dos sete mais `x-default`, Open Graph e JSON-LD `WebApplication` (preço 0, GPL-3.0); `robots.txt`. Sem redirecionar por idioma do navegador. Conteúdo provisório e sem estilo: o visual é da L5. *Conferir:* `npm run build`; um script sobre `dist` que confere título, descrição, canonical, `hreflang` recíprocos e sitemap.
- **L4, sozinha.** Capturas e um vídeo curto do app real, com o Playwright sobre `npm run dev:wasm` (porta 8091), em `landing/src/assets/proof/`. O que capturar sai do contrato de direção. *Conferir:* abrir cada arquivo e ver que mostra o que o nome diz.
- **L5, sozinha.** A página principal em inglês, pelo caminho code-led de `reference/new-work.md` (seção 6): o esboço escolhido na L2 é a composição a seguir, e o contrato de direção (primeira tela, interação principal, movimento) é o que a revisão cobra. Construir a direção por inteiro, sem versão "segura". *Conferir:* capturas em 1440 e 390 px, comparadas com o esboço e com o contrato.
- **L6, sozinha.** A seção "De onde vem" e "grátis" na página principal, a página `open-source` e os avisos no rodapé, com o texto obrigatório acima. *Conferir:* os cinco pontos aparecem na página principal e na `open-source`; o link do código responde.
- **L7, sozinha.** Banner de cookies (Aceitar e Recusar do mesmo tamanho, opt-in em todo país), GA4 com Consent Mode v2 carregado só depois do Aceitar, escolha no `localStorage`, link no rodapé para mudar, página `privacy`. *Conferir, com o Playwright:* nenhum pedido a `google-analytics.com` ou `googletagmanager.com` antes do Aceitar nem depois do Recusar; há pedido depois do Aceitar; sem `PUBLIC_GA_ID`, nem banner.
- **L8, sozinha.** Os seis idiomas, em `src/i18n/`. *Conferir:* o build passa (chaves completas); capturas em 1440 e 390 px de cada idioma, sem texto estourado (alemão, japonês e chinês principalmente).
- **L9, sozinha.** `impeccable detect --json`, o revisor `impeccable-finish-reviewer`, as correções, e o `impeccable-documenter` grava `DESIGN.md` e `.impeccable/design.json`. Lighthouse em inglês e em uma traduzida. *Conferir:* veredito `ship`.
- **L10, sozinha.** `landing/Dockerfile` (build em Node, servidor estático com Brotli/gzip e cache longo), `landing/deploy-coolify.mjs` no molde de `tools/engine-probe/deploy-coolify.mjs`, lendo `~/.config/notavia/coolify-landing.env`, e a seção da landing em `docs/COOLIFY.md`. Não publica. *Conferir:* a imagem sobe aqui e responde 200 com Brotli.
- **L11, com o usuário.** Ele informa o domínio, o DNS e o ID do Analytics; troca o domínio do app para `app.…` no Coolify (e o `SITE_URL` de `~/.config/notavia/coolify.env`); cria o recurso da landing. Publicar, conferir de fora, e ele envia o sitemap no Search Console e no Bing.

## Relatório do agente

Devolva só isto:

```
RESULTADO: PRONTO | BLOQUEADO | PRECISA_DO_USUARIO
TAREFA: L<n>
FEITO: 2 a 4 linhas
CONFERIDO: o que foi conferido e como; e o que não foi
COMMIT: <hash curto> ou "nenhum"
PERGUNTA: só se PRECISA_DO_USUARIO, com as opções e a recomendação
```

Antes de devolver PRONTO: atualize "Próxima tarefa" e acrescente uma linha em "Estado".

## Estado

- **L0 (2026-11-14):** este arquivo e o comando `/landing` criados. Nada da landing existe ainda.
- **L1 (2026-11-14):** `PRODUCT.md` gravado com as respostas do usuário. Sem gerador de imagens: esboços em HTML, caminho code-led.
- **L2 (2026-11-14):** o usuário escolheu, na página de decisão, "A capa do disco" (a capa de um LP em duas tintas, com o app real saindo no envelope interno), entre cinco esboços. O contrato de direção está em `.impeccable/surfaces/landing-src-pages-locale-index-astro.md` (ler com `impeccable.cmd surface-brief read "landing/src/pages/[...locale]/index.astro"`); o esboço escolhido, que a L5 segue, é `.impeccable/mocks/decision/assigned.html`. Conferido: os seis blocos e `seed:fbf244944ba2a4d7` estão no brief. A pergunta que ficou em aberto (o que o botão principal faz em tela de celular) foi respondida na L5: "Abrir com aviso" (ver "Decisões do usuário").
- **L3 (2026-11-14):** Astro 7.4.12 em `landing/` (`@astrojs/sitemap` 3.7.5), 21 páginas (7 idiomas × `index`, `open-source`, `privacy`), sem estilo e com texto provisório. Idiomas e rotas em `src/i18n/locales.ts`; textos em `src/i18n/<locale>.ts`, tipados pelo inglês (`npm run build` roda `astro check` antes e falha se faltar chave); `SITE_URL`/`PUBLIC_APP_URL` em `astro.config.mjs` e `src/config.ts`; `robots.txt` em `src/pages/robots.txt.ts`. Conferido com `npm run check:seo` (`scripts/check-seo.mjs`) com as URLs provisórias e com `SITE_URL`/`PUBLIC_APP_URL` definidos. Falta para a L5: `og:image` (não há imagem ainda) e a frase da marca registrada (L6, conferir o titular).
- **L4 (2026-11-14):** a prova em `landing/src/assets/proof/`, toda do app real (`npm run dev:wasm`, Chrome headless), com "Ode to Joy" (Beethoven, domínio público; melodia usual em dó e mão esquerda simples feita para isto) aberta: `app-score.png` (1200 × 780 a 2×, primeira nota selecionada, para o envelope de 800 × 520), `app-playback.mp4`/`.webm` (1600 × 1040, 12 s, sem som: o app tocando, o cursor correndo pelos compassos 1 a 5 e a vista acompanhando) e `app-playback-poster.png`; `engraving.svg` (a página 1 exportada pelo File > Export > SVG do app) e `engraving-system.svg` (o primeiro sistema recortado dela, sem textos, em `currentColor`, para a pauta da capa). Refazer: `node landing/scripts/proof/make-score.mjs` e `node landing/scripts/proof/capture.mjs` (depois de `npm run dev:wasm`). Proveniência gravada nos PNG (`embed-prompt`, scan 0 faltando), no comentário dos vídeos e no SVG recortado. A aba do app mostra `*ode-to-joy.musicxml` (arquivo importado, sem salvar). Conferido: cada arquivo aberto e visto.
- **L5 (2026-11-14):** a página principal em inglês, na direção "A capa do disco": a capa em duas tintas (Archivo servida pela própria landing, `@fontsource-variable/archivo`), a gravura real da L4 em teal-escuro, o app real no envelope, o adesivo amarelo como única ação, e o "puxar o envelope" (rolar ou apontar o entalhe; mola amortecida sem quique, inclinação pela velocidade; o vídeo real toca e tem botão de pausa; com movimento reduzido o app já aparece fora, sem nada se mexer). No celular, "Abrir com aviso" (decisão do usuário). Abaixo, a contracapa: um cartão com lombada, bloco de catálogo, Lado A e Lado B (cada faixa conferida na seção "Estado" de `docs/PARIDADE.md`; "funciona em tablet" bate com o item 4f, só por simulação, nunca num iPad de verdade), a linha discreta do motor próprio, o texto de contracapa e o adesivo carimbado de novo. Menu compacto na capa em telas estreitas (e nas outras páginas abaixo de 760 px); rodapé novo (`SiteFooter.astro`). As chaves novas caem no inglês nos outros seis idiomas até a L8. Conferido: `npm run build` (com `astro check`), `npm run check:seo`, `node landing/scripts/shots.mjs` (capturas em 1440, 390, 1280 e 820, parado, puxado, entalhe, movimento reduzido e menu, em `.impeccable/review/`; o Chrome sem interface daqui só toca vídeo com decodificação por software, e o script já liga isso), `impeccable detect` vazio, e o revisor `impeccable-finish-reviewer`: `fix` (7 correções), `fix` (1 parcial e 3 regressões) e `ship` (o veredito cobre as correções pontuadas, não uma revisão nova da página inteira). Fica para a L9: o MENU da capa no tablet um pouco menor e ~8 px acima da faixa do catálogo; `og:image`; `DESIGN.md`. O brief (`.impeccable/surfaces/…`) ainda lista em "Unresolved" a pergunta do celular, já respondida.
- **L6 (2026-11-14):** os cinco pontos de "Regras fixas" em três lugares. Página principal: o texto de contracapa da L5 (o parágrafo da origem agora lista o que há no código), os links "código-fonte completo" e "Open source and license", e a linha miúda da marca ao pé. Página `open-source`: o encarte do disco (lombada teal, cartão creme, bloco de catálogo Preço/Cadastro/Licença/Feito de, e uma entrada por ponto: Grátis, De onde vem com o link da GPL em inglês, O código-fonte completo com a lista e o link grande, Independente, Nomes), com o adesivo carimbado; traduzida nos sete idiomas. Rodapé de todas as páginas: grátis, origem, não afiliado, marca, links do código e da GPL. Titular da marca: o site do MuseScore (musescore.org) só diz "© 2026 MuseScore Ltd" e não tem frase de marca legível (as páginas de logotipos e os termos do musescore.com respondem 403 a robôs); o registro da marca nos EUA (USPTO 5625414, de 2018) ainda aparece em nome da MuseScore BVBA nos agregadores. Escrito "MuseScore is a trademark of MuseScore Limited", igual ao `source.html` do app. Conferido: `npm run build` (0 erros), `npm run check:seo`, o novo `npm run check:notices` (`scripts/check-notices.mjs`: cada ponto, no idioma da página, nas 7 principais e 7 `open-source`, e no rodapé das 21; "MuseScore" fora do título e das imagens; com `--online`, `source.html`, `THIRD-PARTY-NOTICES.txt` e a GPL respondem 200, conferido com `PUBLIC_APP_URL` do site de teste do Coolify), `impeccable detect` vazio, capturas em `.impeccable/review/l6/` (1440, 820 e 390; alemão no celular; japonês). Fica para a L8: o título da `open-source` em japonês quebra "オープンソース" em 96 px; o adesivo e o menu ainda em inglês nas traduções.
