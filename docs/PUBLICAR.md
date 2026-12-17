# Publicação automática

Pedido do usuário em 2026-12-16. Todo envio (push) ao `main` no GitHub testa e publica sozinho o app leve (https://app.melodraft.com) e a landing (https://melodraft.com). Está em `.github/workflows/publish.yml`; o andamento aparece na aba **Actions** do repositório.

## O que acontece a cada push no `main`

1. **O que mudou** desde a última rodada que terminou bem. Mudou só documentação: nada é publicado. Mudou só a landing: só ela.
2. **O motor**, guardado pelo GitHub. Só é recompilado quando o código dele muda, ou depois de uma semana sem uso (cerca de uma hora).
3. **Os testes**: `npm test`, o `build:leve` e os testes de navegador, divididos em seis máquinas; na landing, o build e as três conferências (`check:seo`, `check:notices`, `check:consent`).
4. **A publicação**, primeiro o app (Cloudflare Pages) e depois a landing (Docker Hub e Coolify). No fim, cada um é conferido de fora. Depois da landing, o IndexNow (Bing e outros buscadores) recebe os endereços do sitemap; se esse aviso falhar, a rodada continua verde e mostra um aviso amarelo.

Se um teste falha, nada é publicado e o que está no ar continua. A próxima rodada inclui o que ficou para trás.

Se a publicação da landing falha, a página da rodada mostra a etapa e o motivo ("Landing not published"), sem precisar de login. Com "no connection to the Coolify panel", a máquina que o GitHub sorteou não alcança o servidor (visto em 2026-12-17: acontece com algumas, e a causa está na rede antes dele): rodar de novo, que sorteia outra, ou publicar à mão com `node landing/deploy-coolify.mjs`.

## Regras

- **O `main` é o que vai ao ar.** Trabalho inacabado não vai para lá: use outro branch (`wip/...`).
- Para testar uma mudança na própria automação, envie a um branch `ci/...`: roda tudo, menos publicar.
- Publicar sem mudança nenhuma: Actions > Publish > **Run workflow** (no `main`).
- Voltar atrás: `git revert <commit>` e push. Na pressa, no painel do Cloudflare Pages (Deployments > Rollback) ou no Coolify (a tag anterior da imagem).
- Os comandos à mão continuam valendo: `npm run deploy:leve` e `node landing/deploy-coolify.mjs`.

## Senhas (Settings > Environments > `production`)

O ambiente `production` só aceita o branch `main`. Nenhum destes valores vai para o Git.

| Nome | O que é |
|---|---|
| `CLOUDFLARE_API_TOKEN` | token do Cloudflare com uma permissão só: Account > Cloudflare Pages > Edit |
| `CLOUDFLARE_ACCOUNT_ID` | o número da conta do Cloudflare |
| `DOCKERHUB_TOKEN` | token de acesso do Docker Hub (`maxuelt123`), Read & Write |
| `COOLIFY_URL`, `COOLIFY_TOKEN`, `COOLIFY_APP_UUID` | os mesmos de `~/.config/notavia/coolify-landing.env`. O painel é https://coolify.melodraft.com (DNS na Hostinger): sempre `https`, porque o token vai nos pedidos |
