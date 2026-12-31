# A Vitrine do Melodraft: cada músico publica o próprio perfil

Plano aprovado pelo usuário em 2026-12-31. O andamento está em "Onde estamos", no fim: **para continuar numa sessão nova, comece por lá.**

## Por quê

O usuário quer um lugar para as pessoas divulgarem a si mesmas ou a sua marca. A ideia é legítima, mas cobrar por ela ainda não se sustenta: primeiro a Vitrine traz público, o patrocínio vem depois. Os números de uso não ficam aqui, porque o repositório é público.

**Decisões do usuário (2026-12-31)**
- O Conversor nunca vai ser pago.
- O editor continua 100% sem login. **Só entra na conta quem quer publicar na Vitrine.**
- Sem aprovação prévia: o perfil vai ao ar na hora, e qualquer pessoa pode denunciar. A denúncia chega no e-mail dele.
- Uma estrela por pessoa, com ou sem login, e os perfis em ordem por estrelas.
- Entrar com Google, Microsoft e as outras opções gratuitas, do jeito mais rápido possível.
- Sete idiomas.
- Usar o conector (MCP) da Cloudflare para fazer tudo por lá, e a skill impeccable com o MCP do 21st.dev para a página ficar **incrível**.

## Os dois conectores

| | Como liga | O que faço com ele |
|---|---|---|
| **Cloudflare** | O usuário conecta em https://claude.ai/customize/connectors (é o oficial do diretório) e autoriza com permissão de escrita | Criar o banco D1, o Worker, o endereço `vitrine.melodraft.com`, o Turnstile e os segredos que não vêm de fora |
| **21st.dev** | O usuário o adiciona na mesma página, em **+ > Add custom connector**, com o endereço que ele passou: `https://21st.dev/api/mcp`. Se não abrir um login, a chave de https://21st.dev/mcp vai em **Request headers**, com o nome `x-api-key` | Procurar componentes de referência para a página |

- **Situação:** os dois já estão conectados na conta do usuário, mas as ferramentas deles ainda não carregaram nesta sessão. Procurar de novo logo após a aprovação. Se não vierem, só uma sessão nova as tem.
- **Primeiro passo depois da aprovação:** gravar este plano em `docs/VITRINE.md` (sem os números do Analytics, porque o repositório é público) e enviar no branch, para uma sessão nova continuar daqui sem perder nada.
- **Limite na Cloudflare:** só mexo no que for da Vitrine. Nunca nos projetos `notavia` (app) e `melodraft` (landing), no e-mail do domínio nem em registros de DNS que já existem. Antes de criar ou apagar algo na conta, digo o quê.
- **Nenhum dos dois trava o começo:** o código e os testes rodam aqui com o banco local. Sem a Cloudflare, para na V5; sem o 21st.dev, só as telas esperam.
- O comando `claude mcp add --scope user --transport http 21st https://21st.dev/api/mcp` não serve aqui: a rede desta sessão bloqueia `21st.dev` (conferido) e não há navegador para o login. No computador do usuário ele funciona, mas não passa para a nuvem.
- Reserva, se o conector não funcionar: depois da aprovação, abro o formulário seguro para a chave (`request_credential`, endereço `21st.dev`, cabeçalho `x-api-key`), que também libera o site nesta rede. A chave nunca vai no chat nem no Git.

## A página incrível

1. **Impeccable primeiro**, com o mundo que já é do Melodraft (`DESIGN.md`: "A capa do disco", cobalto e tangerina). **A ideia de partida: a Vitrine é uma loja de discos.** Cada pessoa é um disco na prateleira, com a foto ou logo no rótulo; ao tocar, a capa abre e mostra quem é, como a capa dupla de `landing/src/components/Supporters.astro` já faz.
2. **Três direções desenhadas** em 1440 e 390, com perfis de exemplo marcados como exemplo. **O usuário escolhe uma antes de eu construir.**
3. **Os componentes vêm do 21st.dev** (pedido do usuário: "componentes incríveis"). Não construo a página sem ele: se as ferramentas não carregarem, os desenhos esperam uma sessão nova, e o resto (banco, login, denúncia) segue.
   - Para cada peça, escolher entre pelo menos três de lá: a prateleira de discos, a capa que abre, a estrela, os filtros, a tela de entrar, a prévia do perfil enquanto se preenche e a janela de denúncia. Mostrar as escolhidas ao usuário, com o link, junto das três direções.
   - São React com Tailwind, e nem todos dizem a licença. Como na rodada da landing, trago o visual e o movimento para o nosso código, sem React no navegador; código de lá só entra se a licença permitir.
4. **A impeccable garante que nada quebre** (pedido do usuário). Uma etapa só fecha com tudo isto certo:
   - **Tamanhos:** 1600, 1440, 1024, 820, 390 e 360 de largura, e o celular deitado (844×390). Nada cortado, sobreposto nem com rolagem para o lado.
   - **Conteúdo difícil:** nome muito longo, sem foto, sem links, lista vazia, um perfil só e 500 perfis, nas sete línguas (alemão e japonês são os que mais quebram).
   - **Uso:** dedo, mouse, teclado e leitor de tela; zoom de 200%; menos movimento; sem JavaScript, a lista ainda se lê.
   - **Navegadores:** Chromium, Firefox e WebKit (o do iPhone).
   - **Rapidez:** a página abre rápido num celular com rede lenta, e nada pula de lugar ao carregar.
   - `impeccable detect` sem avisos verdadeiros, e tudo isso vira teste automático, para não quebrar depois.
5. No fim, o `impeccable-finish-reviewer` revisa e corrijo o que ele achar.

## Entrar na conta

| Opção | Custo | Entra agora? |
|---|---|---|
| Google | grátis | sim |
| Microsoft | grátis | sim |
| Discord | grátis | sim |
| Código de 6 números por e-mail, pelo Resend | grátis até 100 por dia | sim; é a "conta simples", sem senha |
| Facebook | grátis, mas a Meta pode pedir verificação de empresa | depois, se ela liberar sem isso |
| Apple | US$ 99 por ano | não |
| Spotify | só 5 pessoas por aplicativo | não |

O código pelo Resend dispensa os US$ 5 por mês da Cloudflare. Passou de 100 no dia, a tela sugere os outros botões.

## Como funciona

**Publicar:** entrar, preencher uma tela só (nome, o que faz, cidade ou "online", uma frase, foto, até 4 links), marcar que tem 18 anos ou mais e aceita as regras, e Publicar. Um perfil por conta. Editar, esconder e apagar a conta na mesma tela; apagar leva tudo na hora.

**Estrela:** um toque dá, outro tira. Uma por pessoa, e a pessoa é a conta, o navegador e o aparelho juntos (`tie()`, `voters()` e `star()` em `profiles.ts`, tabela `devices`, migração 0005; pedido do usuário em 2026-12-31, que achou como dar duas). Quem sai da conta não vira outra pessoa, nem para dar estrela a si mesmo. Quem entra leva para a conta as estrelas que o navegador já tinha dado, e a repetida some. O aparelho é um código da conexão com o tipo de navegador, esquecido em 30 dias: pega a janela anônima e quem apaga os cookies. Só o IP não serve, porque uma escola ou uma casa inteira contaria como uma pessoa. Quem é barrado por ter um aparelho igual ao de outro na mesma rede entra na conta e dá a sua. O que ainda passa: outro navegador ou outra rede, sem conta.
- Voto sem login sempre pode ser burlado (janela anônima, outro aparelho). Reduzimos com limite por conexão e a verificação Turnstile quando houver exagero; não some de todo.
- Ordem: sempre por mais estrelas; com o mesmo número, quem chegou por último vem antes. O usuário tirou a escolha de ordem e a "Em destaque" em 2026-12-31. Com filtro por tipo, cidade e língua.

**Denúncia:** botão em todo perfil, sem precisar de login: motivo e um texto opcional.
- Cada uma manda um e-mail a `contato@melodraft.com` com o perfil, o motivo e um link para **Ocultar, Manter ou Banir**. O link abre uma página que pede confirmação, para um antivírus de e-mail não agir sozinho.
- **Nenhuma denúncia oculta um perfil sozinha, seja qual for o número** (decisão do usuário em 2026-12-31: a regra das 3 denúncias deixava pessoas combinadas derrubarem alguém por maldade). Só ele decide, pelo e-mail. A mesma pessoa ou conexão conta uma vez por perfil, e depois de "Manter" não denuncia o mesmo perfil de novo. Com mais de 6 em aberto no mesmo perfil, só as urgentes (golpe, sexual, menor de idade) ainda mandam e-mail; a página de decisão mostra as 20 mais novas.
- Conteúdo sexual, menor de idade e golpe chegam como URGENTE.
- Cada perfil novo também manda um aviso curto. Não é aprovação: ele já está no ar.

**Barreiras automáticas**, no lugar da aprovação: só links `https`, com `rel="ugc nofollow noopener"`; lista de palavras proibidas; limite de tentativas; a foto é refeita em tamanho pequeno no aparelho, sem o local do GPS, e o servidor recusa o que não for assim. Uma chave desliga novos cadastros na hora.

## Construção

**Um serviço novo, `vitrine/`, em `vitrine.melodraft.com`:** um Cloudflare Worker em TypeScript com o banco D1, na conta que já existe. Páginas prontas do servidor, para o Google achar. Fica separado do editor de propósito: o que um desconhecido publica nunca roda no endereço onde estão as partituras.

- Fotos pequenas (até 100 KB) no próprio D1: sem outro serviço de arquivos.
- Plano gratuito: 100.000 acessos por dia e 500 MB por banco. Confirmar na documentação os limites diários de leitura e escrita antes de começar.
- **Login:** feito no servidor (OAuth com PKCE, `state` e `nonce`), sem script de terceiros. Cookie `__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax`; toda mudança confere a origem do pedido.
- A conta é o par provedor + identificador dele. Nunca juntar contas só pelo e-mail: o e-mail que a Microsoft informa não é prova de dono.
- Guardar o mínimo: identificador, e-mail (nunca mostrado) e o perfil. Endereço IP só como código com chave, apagado em 30 dias.
- Segredos só na Cloudflare. O repositório é público.

**Etapas, cada uma testada antes da próxima**
0. **V0:** ligar os conectores e desenhar as três direções; o usuário escolhe.
1. **V1:** o Worker, o banco, a lista, a página de cada perfil, os sete idiomas, os cabeçalhos de segurança.
2. **V2:** as quatro entradas, a tela do perfil, a foto, apagar a conta.
3. **V3:** estrelas, ordem, denúncia, e-mails e a página de decisão.
4. **V4:** ligar ao resto:
   - item "Vitrine" no Início do app (modelo: `leve/src/support.ts`), que abre em outra aba, e link em `landing/src/components/SiteFooter.astro`;
   - evento anônimo `vitrine_open` em `leve/src/appEvents.ts`;
   - **textos "sem cadastro":** continuam verdadeiros para o editor, mas "nem conta" e "não há formulário" em `landing/src/i18n/*.ts` e `PRODUCT.md` precisam dizer que a conta existe só para publicar na Vitrine;
   - privacidade, cookies e uma página de regras, nas sete línguas;
   - novidade em `leve/src/news/news.ts` e número em `landing/src/version.ts`;
   - **busca "O que você quer fazer?"**: conferir tudo por `tools/leve/busca/LEIA.md`, "A cada mudança no app", em cada língua, e dizer o que mudou;
   - publicação própria em `.github/workflows/publish.yml`; `docs/VITRINE.md` com como cuidar dela; as decisões em `docs/LEVE.md` e `docs/LANDING.md`.
5. **V5:** publicar, com o usuário.

"Quem usa e aprova" (`landing/src/supporters.ts`) continua à parte e nunca se vende; a Vitrine diz que aparecer nela não é recomendação do Melodraft.

## O que só o usuário pode fazer (passo a passo na V5)

- ~~Ligar os conectores da Cloudflare e do 21st.dev.~~ Feito em 2026-12-31.
- Criar os aplicativos de login no Google, na Microsoft e no Discord, e a conta no Resend.
- Dar ao token da Cloudflare que o GitHub usa para publicar acesso a Workers e D1.
- Convidar os primeiros perfis, para a página não abrir vazia.
- Mostrar as regras a um advogado: o STF ampliou em 2025 a responsabilidade de quem hospeda conteúdo de terceiros, e o ECA Digital vale desde março de 2026.

## Depois: patrocínio (não construir agora)

Rever após um mês inteiro no ar. De 1 a 3 lugares com a palavra "Patrocinado", aprovados à mão (em anúncio pago, a responsabilidade do site é presumida) e fora da ordem por estrelas: **estrela não se compra**. Antes do primeiro: licença do modelo de voz GAME, que é não comercial (`docs/CONVERSOR.md`, linha 41), ou volta ao Basic Pitch; textos "Hoje não há anúncio"; contador.

## Verificação

- **Testes do Worker** com banco local: cada entrada com um provedor de mentira; código errado, vencido e repetido; `state` trocado; perfil de outra conta; estrela repetida e em si mesmo; dez denúncias não ocultam, e a mesma pessoa conta uma vez; link de decisão vencido; HTML e `javascript:` nos textos e links; foto falsa, grande e com GPS; apagar a conta não deixa nada.
- **Telas:** a lista inteira de "A impeccable garante que nada quebre", acima.
- **Editor:** `npm test` e `npm run test:leve`; sem login, tudo como hoje, e nenhum pedido à Vitrine até a pessoa clicar.
- **Landing:** `npm run build`, `check:seo`, `check:notices`, `check:consent`.
- `security-review` do que foi feito e `npm run check:exposed` antes de cada push. Tudo no branch `claude/jolly-hypatia-uc2q66`. Ir ao `main` publica: só com o ok do usuário.

## Reserva: o PostgreSQL do usuário

Combinado em 2026-12-31: se o banco da Cloudflare (D1) deixar de ser suficiente, a Vitrine passa para o PostgreSQL que o usuário já tem.

- **Quando trocar:** perto de 5 milhões de linhas lidas ou 100.000 escritas por dia, ou de 500 MB. Não antes: o D1 é grátis e não expõe o banco do usuário à internet.
- **Como:** pelo Hyperdrive da Cloudflare, que liga o Worker a um PostgreSQL que já existe. No plano grátis são 100.000 consultas por dia, **menos folga que o D1**, então para crescer de verdade a troca vem junto com o plano pago da Cloudflare, que não tem esse limite. A senha do banco fica só na Cloudflare.
- **O que muda no código:** só `account.ts`, `limits.ts`, `mail.ts`, `profiles.ts` e `index.ts` falam com o banco, sempre por `env.DB` (a interface `Database` de `vitrine/src/env.ts`). Uma camada com a mesma interface resolve quase tudo; à mão ficam `INSERT OR IGNORE`, `instr`, `MAX(a, b)` e os `?` dos parâmetros.
- **O que confirmar antes:** se o banco aceita conexão de fora com TLS, e um usuário só para a Vitrine, em um esquema separado do resto.

## Onde estamos

- **No ar com a 4.11.0 desde 2026-12-31, 18h13, e aberta ao Google desde as 19h14** (`INDEX` em `1`), com o ok do usuário. O que foi conferido: `docs/LEVE-REGISTRO.md`, "A publicação da 4.11.0". O roteiro de "Para quem publicar", logo abaixo, está feito.
- **O visual é o Mural, escolhido pelo usuário em 2026-12-31** entre cinco versões desenhadas (https://claude.ai/artifact/7JT3qQSNKAATZmAMrajwST, privado). A primeira, a loja de discos com o caixote, "não ficou incrível" e saiu; o que este arquivo diz dela acima ("A página incrível") é história. Regras do Mural: `.impeccable/surfaces/vitrine.md`. A busca responde enquanto se digita e procura também na frase; quem não tem foto escolhe um de 14 desenhos (`vitrine/src/art.ts`). O usuário não quer configurar nada, só ver o resultado.
- **Entrar:** a conta simples é a chave de acesso do próprio aparelho (digital, rosto ou PIN), que não depende de conta em outra empresa. Google, Microsoft, Discord e o código por e-mail estão prontos no código e cada botão aparece quando os valores dele existirem no Worker (nomes em `vitrine/src/env.ts`).
- **Código:** em `vitrine/`. `npm run dev:vitrine` abre aqui, com perfis de exemplo; `npm run test:vitrine` testa o servidor e as páginas (8 tamanhos, 7 línguas); `npm run build:vitrine` faz `dist-vitrine/worker.js`.
- **A página responde em https://vitrine.melodraft.com** desde 2026-12-31, já com o Mural (migração `0002_art.sql` aplicada), sem link em lugar nenhum e fechada ao Google. Conferido lá: a página, a busca ao digitar, o perfil, a tela de entrar; antes, a estrela, a denúncia e a chegada do e-mail dela. Já houve um perfil de teste publicado por uma pessoa de verdade, então criar conta com a chave do aparelho funciona. **Esse perfil é dela: não apagar sem pedir.** Não conferido: Firefox e Safari.
- **No app e no site (4.11.0):** o item no Início, o link no rodapé, os textos de privacidade e cookies, a novidade e a busca. O app só deve ir ao ar com a Vitrine já no ar.
- **O nome fica "Vitrine", dito como "Vitrine do Melodraft"**, com uma explicação ao lado nas línguas em que a palavra não diz nada (inglês, japonês, chinês).
- **Os ganchos, construídos no branch em 2026-12-31** (o usuário escolheu a versão A do site; os desenhos estão em `.impeccable/mocks/vitrine-ganchos/`):
  - **Página inicial do site** (`landing/src/components/Vitrine.astro`), depois de "Quem usa e aprova": a pessoa escreve o nome, escolhe o que é e se vê no mural. O nome vai para a Vitrine depois do `#` do endereço, que nenhum navegador envia a servidor, e só no clique: o link da página nunca o tem, para o Analytics não o ler.
  - **Fim dos guias** (`VitrineTeach.astro`): "Você dá aula?".
  - **App** (`leve/src/vitrineOffer.ts`): depois de uma exportação que deu certo, um aviso que não toma o teclado. Aparece uma vez e só volta depois de 90 dias, qualquer que seja a resposta. O navegador guarda só o dia (`leve.vitrine`), como a página de cookies diz. Eventos: `vitrine_offer` e `vitrine_open`, com de onde.
  - **Imagem para o story** (`vitrine/src/client/story.ts`): 1080×1920, feita no navegador de quem publicou, na tela "Você está na Vitrine!" e no próprio perfil.
- **Convite com o perfil já preenchido:** `https://vitrine.melodraft.com/pt-br/enter#name=…&kind=teacher&art=violin&sleeve=ink&online=1&city=…&phrase=…&link=…&link=…` (mais `lang`). A pessoa vê o perfil pronto, entra, confere, aceita as regras e publica: nada é enviado antes. **Decisão do usuário (2026-12-31): só uma pessoa, que o usuário já conhece, é convidada assim, sem lista de outros profissionais, e nenhum perfil é publicado por outra pessoa em nome de alguém.** Mandar só quando a Vitrine abrir. Os links de convite levam dados de gente de verdade: vão só ao usuário, na conversa, nunca neste repositório.

- **A Vitrine é a 4.11.0:** a 4.10.0 saiu com o vídeo no Conversor. O `main` até `4.10.0` já está junto no branch.
- **Se o D1 não bastar:** o usuário tem um PostgreSQL próprio e ofereceu usá-lo (2026-12-31). O D1 grátis dá 5 milhões de linhas lidas e 100 mil escritas por dia, e 500 MB. Trocar é mexer em `Database` (`vitrine/src/env.ts`) e nas consultas, com o Hyperdrive no meio.

## A foto

Pedido do usuário em 2026-12-31: a pessoa enquadra a imagem como quer, e a imagem não perde qualidade.

- **Enquadrar** (`client/frame.ts`): ao escolher a imagem, ela aparece numa moldura quadrada. A pessoa arrasta com o dedo ou o mouse e aproxima com a barra, dois dedos, a roda ou as teclas. No menor zoom a imagem cabe inteira, sobre a cor dos próprios cantos (um logo no branco) ou o azul claro. Imagem pequena recebe um aviso.
- **Aparece como foi enquadrada:** a foto é sempre mostrada inteira, em quadrado, no mural, no perfil e na prévia. O nome fica num pé embaixo dela. Só os desenhos ocupam ladrilhos altos.
- **Dois tamanhos** (migração 0004): 1280 pontos e até 480 KB para o perfil e o ladrilho grande, 640 pontos e até 150 KB para o mural. Antes era um só, de 640 pontos e 98 KB, esticado até o dobro. As fotos de antes continuam aparecendo, mas só ficam nítidas se a pessoa escolher a imagem outra vez, porque o arquivo original nunca foi guardado.
- **iPhone e Safari:** o navegador escreve notas no JPEG, e o servidor recusa notas (é onde vai o local). `bare()` as tira antes do envio.
- **Espaço:** cada foto ocupa perto de 0,2 a 0,8 MB do D1, e o banco grátis tem 500 MB. Com mais de 500 fotos, olhar o tamanho e pensar no R2.

## Segurança do servidor

Revisão inteira em 2026-12-31, a pedido do usuário; os ataques ficam em `tests/server.test.ts`, "somebody who means harm". Fechado nela: vários pedidos de estrela no mesmo instante valiam uma cada um (agora a própria gravação confere o aparelho); sem conta, só da segunda estrela na mesma conexão em diante se confirma que é uma pessoa (era da quinta); o tamanho do que chega é medido, e não o que o pedido diz; uma foto WebP não pode ter uma parte pequena e outra gigante; denúncias urgentes em um perfil param de mandar e-mail em 30.

O que fica: quem troca de internet e de navegador ainda dá outra estrela sem conta. E o plano grátis da Cloudflare tem um limite de pedidos por dia, que alguém com muita máquina pode gastar e tirar a Vitrine do ar até o dia virar, sem ler nem mudar nada.

Regra na Cloudflare desde 2026-12-31, com o ok do usuário (zona `melodraft.com`, fase `http_ratelimit`): a mesma conexão com mais de 600 pedidos à Vitrine em 10 segundos espera 10 segundos. É a única regra desse tipo que o plano grátis dá, e vale só para `vitrine.melodraft.com`. Uma pessoa que abre o mural, rola, busca e entra em um perfil faz uns 60 pedidos: o número é alto para uma escola inteira caber em uma conexão. Segura uma enxurrada de um lugar só, e não um ataque paciente ou de muitos lugares.

## O texto do perfil

"Sobre você" aceita 1.000 caracteres (`MAX.phrase` em `check.ts`; eram 280 até 2026-12-31) e guarda os parágrafos: no máximo uma linha vazia entre dois, e 31 linhas ao todo. O contador fica embaixo do campo. O que passa do limite não é cortado: a página avisa, e só não deixa salvar. No perfil, um texto com mais de 300 caracteres usa letra menor, e no computador a foto acompanha a leitura. O Google e os links compartilhados recebem só o começo, em uma linha.

## O story

O botão "Criar story do Instagram" (`client/story.ts`) desenha uma imagem de 1080 por 1920 no próprio navegador. A foto vai inteira, no quadrado em que a pessoa a enquadrou, e o nome dela é o maior texto; o Melodraft só assina em cima. O alto e o pé ficam livres para os botões do Instagram. Ao compartilhar ou baixar, o link do perfil é copiado, e a página diz como colar na figurinha "Link", porque uma imagem não leva link.

## Números

Pedido do usuário em 2026-12-31: os dois, cada um para quem precisa dele.

- **O dono do perfil** vê em "Meu perfil" as visitas e os cliques nos contatos dos últimos 30 dias (tabela `visits`, migração 0003, `visit()` e `seen()` em `profiles.ts`). Conta com ou sem cookies aceitos: uma pessoa vale uma vez por dia, por um código da conexão com o navegador que a limpeza diária apaga. Não conta o dono (se estiver na conta), robôs conhecidos nem perfil fora do ar. Com menos de 10 visitas aparece o convite para compartilhar, e não o número. Só ele vê; nada em público.
- **O usuário** vê o total no Google Analytics, pela skill `painel` (que fica fora do Git). É a mesma propriedade do site e do app, `GA_ID` no Worker, e a mesma resposta de cookies (`client/consent.ts`, cookie `melodraft-consent` em `.melodraft.com`). O Google nunca recebe qual perfil foi visto, o que foi procurado nem o que foi escrito: o título e o endereço vão sem isso. A página de decidir denúncia não tem Analytics.
- **Não conferido:** a chegada dos números ao Analytics de verdade, porque a nuvem não alcança o Google Analytics. Ver no Tempo real do Analytics depois de publicar.

**Para a skill `painel`, uma seção "Vitrine":** filtrar por `hostName` = `vitrine.melodraft.com` e trazer:
- pessoas e `page_view`, por `pageTitle`: "Vitrine" (o mural), "Vitrine: perfil", "Vitrine: outra página";
- de onde vieram (`sessionSource`), país e aparelho;
- eventos `vitrine_publish` (perfil novo), `vitrine_star`, `vitrine_share` e `vitrine_contact`, este com `tipo` (instagram, youtube, whatsapp, facebook, tiktok, spotify, soundcloud, outro);
- do site e do app: `vitrine_open` (no app, com `onde`: inicio, busca, exportar) e `vitrine_offer`;
- o evento conta só quem aceitou os cookies. `tipo` e `onde` só aparecem se forem dimensões personalizadas de evento no Analytics e estiverem em `gaDimensoesEventos` do painel.

Metas para decidir, um mês depois de no ar, se vale vender espaço (palpite combinado com o usuário, não regra do mercado): 50 perfis, 100 visitas por dia na Vitrine e gente clicando nos contatos.

## Para quem publicar

**Ficou para a próxima publicação** (enviado ao `main` enquanto a 4.11.0 saía): os textos de cookies e de privacidade do site e uma frase do aviso de cookies do app, nas sete línguas, que dizem que a resposta vale também para a Vitrine. O contador e o Analytics já estão no ar na Vitrine, então é bom não demorar. A frase muda o app: se sair sozinha, sem outra novidade, `check-version.mjs` pede um commit marcado com `[sem novidade]` (ele diz como); se sair com uma versão nova, não é preciso nada.

O que segue é o roteiro da 4.11.0:


1. **Nada a juntar:** o código já está no `main`. O próximo envio que publica o app e o site leva a Vitrine junto, porque `publish.yml` compara com a última publicação que deu certo.
2. **O número:** a Vitrine é a 4.11.0, em `landing/src/version.ts` e no topo de `leve/src/news/news.ts`. Se outra versão sair na mesma publicação, juntar as novidades numa só ou pôr a outra depois dela. Nunca um número menor.
3. **O que não rodou na nuvem:** os testes que pedem os sons, o Firefox e o Safari. A publicação de 2026-12-31 foi cancelada antes de eles terminarem, então é nela que a Vitrine passa por eles pela primeira vez.
4. **Depois de no ar:** conferir o item "Vitrine" no Início do app, o aviso depois de exportar, a seção "Apareça na Vitrine" e o rodapé do site.
5. **Só então**, pelo conector da Cloudflare, pôr a variável `INDEX` em `1` no Worker `vitrine` (as outras ficam, com `inherit`), para o Google achar a página. Avisar o usuário: ele espera isso para mandar um convite.
6. **Conferir no Tempo real do Analytics** que as visitas à Vitrine chegam (`vitrine.melodraft.com`), depois de aceitar os cookies nela.

O Worker `vitrine` já está com o código do `main`: não precisa publicar de novo.

## Como cuidar dela

- **O que há na Cloudflare:** o Worker `vitrine`, o banco D1 `vitrine`, o Turnstile "Vitrine Melodraft" e o endereço `vitrine.melodraft.com`. Mais nada da conta é dela.
- **Segredos no Worker** (nunca no Git): `SECRET`, `MAIL_TO`, `TURNSTILE_SECRET`. Trocar o `SECRET` invalida os links dos e-mails já enviados e o login por código de e-mail das contas que existem: não trocar sem precisar.
- **Aparecer no Google:** só com a variável `INDEX` em `1`. Sem ela, toda página diz `noindex` e o `robots.txt` fecha tudo.
- **Denúncia:** chega por e-mail com o link de decisão (vale 60 dias). A mesma página fecha e abre novos cadastros.
- **Publicar uma versão nova:** com o wrangler e um token que alcance Workers e D1, `npm run build:vitrine` e `npx wrangler deploy -c vitrine/wrangler.jsonc` (com o `database_id`). Numa sessão na nuvem, sem token: pelo conector da Cloudflare, enviar o `worker.js` ao Worker `vitrine` com `keep_bindings`, para os segredos ficarem. O arquivo é grande demais para ir no pedido: vai em pedaços para uma tabela temporária `carga` do D1 da Vitrine, pela importação do D1 (`/d1/database/{id}/import`, que dá um endereço para o `curl`), e de lá para o Worker, conferindo o SHA-256; depois a tabela sai.
- **Pelo GitHub (`publish.yml`):** ainda não. Falta o token que o GitHub usa ter acesso a Workers e D1.
- **Migrações:** cada arquivo novo em `vitrine/migrations/` roda uma vez no D1 e entra na tabela `d1_migrations`.
