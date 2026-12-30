# Publicação automática

Pedido do usuário em 2026-12-16. Todo envio (push) ao `main` no GitHub testa e publica sozinho o app leve (https://app.melodraft.com) e a landing (https://melodraft.com). Está em `.github/workflows/publish.yml`; o andamento aparece na aba **Actions** do repositório.

## O que acontece a cada push no `main`

1. **O que mudou** desde a última rodada que terminou bem. Mudou só documentação: nada é publicado. Mudou só a landing: só ela. Se o app mudou e o número da versão é o que já está no ar, a rodada para aqui mesmo, em segundos ("As novidades", abaixo).
2. **O motor**, guardado pelo GitHub. Só é recompilado quando o código dele muda, ou depois de uma semana sem uso (cerca de uma hora).
3. **Os testes**: `npm test`, o `build:leve` e os testes de navegador, divididos em seis máquinas; na landing, o build e as três conferências (`check:seo`, `check:notices`, `check:consent`). E a **varredura de dados expostos** (abaixo), no Git e em cada build: se ela acha algo, nada é publicado.
4. **A publicação**, primeiro o app e depois a landing, cada um no seu projeto do Cloudflare Pages (`notavia` e `melodraft`). No fim, cada um é conferido de fora. Depois da landing, o IndexNow (Bing e outros buscadores) recebe os endereços do sitemap; se esse aviso falhar, a rodada continua verde e mostra um aviso amarelo.

Se um teste falha, nada é publicado e o que está no ar continua. A próxima rodada inclui o que ficou para trás.

Se a publicação da landing falha, a página da rodada mostra a etapa e o motivo ("Landing not published"), sem precisar de login. A conferência de fora espera a versão nova aparecer por até uns 3 minutos e compara todos os arquivos com os publicados, pedindo as páginas também como um navegador (o Cloudflare só acrescenta código para navegadores: "to a browser"): "not the file published" quer dizer que a versão no ar é outra, ou que algo do Cloudflare mudou a página no caminho (Email Address Obfuscation, Rocket Loader e Web Analytics ficam desligados na zona `melodraft.com`). "The server set a cookie" também é coisa da zona (Bot Fight Mode, por exemplo): a política de cookies diz que não há outros.

## Regras

- **O `main` é o que vai ao ar.** Trabalho inacabado não vai para lá: use outro branch (`wip/...`).
- **Antes de todo push no `main` que mude o app** (`leve/`, `tools/leve/`, `package.json`), o mesmo código passa inteiro num branch `ci/...` (`git push origin HEAD:refs/heads/ci/<nome>`): o GitHub roda tudo em seis máquinas, em uns 22 minutos, sem publicar (decisão do usuário em 2026-12-29). Mudou o app depois disso, passa de novo; só documentação, não precisa.
- **Antes de todo push, também para o `ci/...`:** `npm run check:exposed` no computador. O repositório é público, e só aqui ele compara com os valores reais.
- **De reserva, `npm run test:linux`,** com o Docker ligado: quando o GitHub estiver fora do ar, ou para investigar aqui um teste que falhou lá. Roda no Docker o que o GitHub roda antes de publicar (o Ubuntu 24.04, os mesmos navegadores, o Node do `publish.yml` e a placa de som virtual): `npm test`, o `build:leve` e todos os testes de navegador, numa cópia da pasta como ela está, sem mexer no `node_modules/` nem no `dist-leve/` daqui. Leva de 45 a 60 minutos (a primeira vez, uns 10 a mais, para fazer a imagem de 4 GB, que fica no Docker); o que falhar fica em `.cache/test-linux/`. O Chromium do Linux não é o do Windows: em 2026-12-17 ele recusou um nome da `Permissions-Policy` que o Windows aceitava, e os testes só falharam no GitHub. Com `-- --no-unit -g "<nome>"`, só os testes de navegador com esse nome.
- Uma mudança na própria automação também se testa num branch `ci/...`.
- **Deixar algo no `main` para a próxima publicação:** `[skip ci]` na mensagem do último commit do push. O GitHub não testa nem publica esse push; a rodada seguinte compara com a última que deu certo, e leva tudo junto, seja qual for o push. Por isso, antes, o mesmo código passa num branch `ci/...`.
- Publicar sem mudança nenhuma: Actions > Publish > **Run workflow** (no `main`).
- Voltar atrás: `git revert <commit>` e push. Na pressa, no painel do Cloudflare Pages, no projeto do app (`notavia`) ou da landing (`melodraft`): Deployments > Rollback.
- Os comandos à mão continuam valendo: `npm run deploy:leve` e `node landing/deploy-pages.mjs`.
- **Reserva da landing:** o Coolify (`node landing/deploy-coolify.mjs`, com o DNS de `melodraft.com` de volta ao servidor; `docs/COOLIFY.md`).

## As novidades

Toda publicação que muda algo que a pessoa percebe, função nova ou correção, leva um número novo e o texto dele (L46; o usuário confirmou em 2026-12-30: a pessoa tem de poder acompanhar o que mudou em cada versão). Cada item já deixa a sua linha quando fica pronto (regra 10 de `docs/LEVE.md`); na publicação, só se confere se falta alguma. O popup abre uma vez em cada aparelho, e tudo fica em Ajuda > Novidades.

1. **O número**, em `landing/src/version.ts` (o único lugar; o app e a landing o leem): função nova sobe o do meio (4.9.0), conserto pequeno sobe o último (4.8.1). Publicação só com ajuste interno: não mexa em nada disto, e o popup não abre.
2. **O texto**, em `leve/src/news/news.ts`, no alto da lista: a versão, o mês em que vai ao ar, em `main` de 2 a 4 novidades (num conserto pequeno, basta 1) e em `more` o resto, sempre nas sete línguas. Só o que já funciona, em frases para músicos, sem nome de ninguém nem o nome MuseScore. `icon` é um desenho de `leve/index.html` (`<symbol id="i-...">`).
3. **Conferir:** `npx vitest run tests/unit/leveNews.test.ts`. Ele falha se o número mudar sem texto, se faltar uma língua ou se o texto for longo demais. Para ver nas telas: `npm run test:leve -- leveNews` (com `NEWS_SHOTS=<pasta>`, guarda as capturas).

### Sem número novo, não publica

A conferência `tools/leve/check-version.mjs` (L46b) roda no primeiro job, também nos branches `ci/...`, e para tudo se o app mudou e o número é o que está no ar. A página da rodada mostra os commits e o que fazer:

- **A pessoa percebe:** suba o número e escreva o texto (os passos 1 e 2 acima).
- **Ninguém percebe:** termine a **primeira linha** do commit com `[sem novidade]` (outras marcas, como `[skip ci]`, podem vir depois). Cada commit que mexeu no app precisa da sua; no meio da mensagem ela não vale.
- **O commit já foi enviado sem a marca:** `git commit --allow-empty -m "Ajuste interno [sem novidade]"`. Um commit marcado e sem arquivo nenhum vale por todos os anteriores a ele.
- **Voltar atrás:** um commit de `git revert` (com a mensagem que o Git escreve) vale como marcado, e é o único que pode baixar o número.

Não contam como app: a documentação, os testes, a automação, `package.json` e `package-lock.json`, e as ferramentas de conferir, medir e ensinar de `tools/leve/`. Uma troca de biblioteca que a pessoa perceba pede o número à mão. Para rodar aqui: `node tools/leve/check-version.mjs <commit que está no ar>`.

O 4.7.6 gravado dentro dos arquivos é outro número (`leve/src/engineVersion.ts`, a versão do motor) e não muda nunca por causa disto.

## Varredura de dados expostos

`npm run check:exposed` procura chaves, tokens e senhas nos arquivos do Git, nos commits que ainda não foram ao GitHub e nos builds que estiverem na pasta (`landing/dist`, `landing/dist-pages`, `dist-leve`). Nos builds, procura também caminhos do computador, `localhost`, mapas de código e arquivos do projeto. No computador do usuário, compara ainda com os valores reais de `~/.config/notavia/*.env`, só na memória. Diz o arquivo, a linha e a regra; **nunca o valor**. Leva uns 10 segundos e só precisa do Node.

- `npm run check:exposed -- --history`: todos os commits (uns 50 s). `-- --since <commit>`: só os de lá para cá.
- `npm run check:exposed -- --live`: os quatro endereços no ar (a landing e o app, e os `pages.dev`): arquivos internos que respondam, a página inicial com os scripts dela, e os cabeçalhos. No app, a falta de cabeçalhos é só aviso, até a L19 de `docs/LEVE.md`.
- `npm run test:exposed`: prova que cada regra acha o seu exemplo (falso).

No GitHub, roda a cada push (job `exposed`, com os commits desde a última rodada boa). **O repositório é público: o que foi no push já foi visto.** O job impede a publicação nos sites, não o vazamento; por isso, rode o comando antes do push.

**Se ele achar algo:**

1. É uma chave de verdade: **troque-a primeiro** no serviço (Cloudflare, Coolify, Docker Hub, GitHub), apagando a antiga, e atualize onde ela é usada. Só depois limpe o arquivo. Se o commit não foi ao GitHub, refaça-o; se foi, apagar do histórico não resolve: o que protege é a chave antiga não valer mais. Registre então a exceção, para a conferência voltar a passar.
2. Não é segredo: registre em `tools/exposed/allow.json`, com o código entre colchetes que o comando mostra no computador (no GitHub ele não aparece): `[{ "rule": "GitHub token", "path": "docs/exemplo.md", "value": "0123456789ab", "why": "exemplo inventado" }]`. O `path` aceita `*` (os arquivos dos builds mudam de nome). Um valor real de `~/.config/notavia` não tem exceção.

Não olha dentro de arquivos compactados (`.mscz`) nem o desenho das imagens. O número do servidor, que está em commits antigos, não conta no `--history` (o histórico não foi reescrito).

## Senhas (Settings > Environments > `production`)

O ambiente `production` só aceita o branch `main`. Nenhum destes valores vai para o Git.

| Nome | O que é |
|---|---|
| `CLOUDFLARE_API_TOKEN` | token do Cloudflare com uma permissão só: Account > Cloudflare Pages > Edit |
| `CLOUDFLARE_ACCOUNT_ID` | o número da conta do Cloudflare |
| `DOCKERHUB_TOKEN` | **sem uso desde a L57** (era da landing no Coolify). Token de acesso do Docker Hub (`maxuelt123`), Read & Write |
| `COOLIFY_URL`, `COOLIFY_TOKEN`, `COOLIFY_APP_UUID` | **sem uso desde a L57.** Os mesmos de `~/.config/notavia/coolify-landing.env`. O painel é https://coolify.melodraft.com (DNS no Cloudflare, sem proxy): sempre `https`, porque o token vai nos pedidos |
