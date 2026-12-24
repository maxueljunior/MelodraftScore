# Publicar a versão WebAssembly no Coolify

**SUSPENSO desde 2026-12-16 (decisão do usuário): o protótipo saiu do ar no Coolify; não rodar `deploy-coolify.mjs` do protótipo até ele pedir.** A landing (mais abaixo) não muda.

Item 3f de `docs/PARIDADE.md`. O que está pronto e como foi conferido está em `docs/EVIDENCE.md`, seção 8, "Publishing on Coolify".

O build (o `.wasm` tem 82 MB) não fica no Git, então o Coolify não consegue montar o site a partir do repositório. A imagem é montada neste computador, enviada para um registro de imagens, e o Coolify a baixa de lá (recurso **Docker Image**). O contêiner serve por http na porta 8080; o HTTPS fica com o Coolify.

## Neste computador

1. Confira se o build está atualizado (`.cache/phase0/out/web`). Se não estiver: `bash tools/engine-probe/rebuild.sh <nome>`.
2. Entre no registro, uma vez. Por exemplo, no GitHub: `docker login ghcr.io` (usuário do GitHub e um token com `write:packages`).
3. Monte e envie a imagem, para servidores Intel/AMD e ARM:

   ```sh
   PUSH=1 bash tools/engine-probe/make-site-image.sh ghcr.io/<usuario>/<nome>:4.7.6-1
   ```

   Ela tem cerca de 500 MB compactada. No GitHub, o pacote nasce privado: deixe-o público, ou faça `docker login ghcr.io` também no servidor do Coolify.

## No Coolify

4. **+ New** → **Docker Image**. Em **Image Name**, `ghcr.io/<usuario>/<nome>`; em **Tag**, `4.7.6-1`. **Save**.
5. Em **General**:

   | Campo | Valor |
   | --- | --- |
   | Ports Exposes | `8080` |
   | Port Mappings | vazio |
   | Domains | `https://<seu domínio>` (com o DNS apontando para o servidor) |

6. Em **Advanced**, desmarque **Enable gzip compression**. O site já manda os arquivos compactados; com a opção ligada ele funciona, mas os downloads do código-fonte vêm sem o tamanho total.
7. **Health check:** ligado, host `127.0.0.1` (não `localhost`: no contêiner, `localhost` vira `::1`, e o servidor só escuta em IPv4; com `localhost` o teste falha e o Coolify desfaz o deploy), caminho `/`, porta `8080`.
8. **Deploy.** No log deve aparecer `WebAssembly version: http://0.0.0.0:8080`.

## Conferir

- [ ] `https://<seu domínio>` abre o app (na primeira visita, cerca de 22 MB de download).
- [ ] F12 → Network: `MuseScoreStudio.wasm` com `content-encoding: br`.
- [ ] O link "Source code and licenses" da barra abre a página do código, e os downloads funcionam (o código completo tem 124 MB, os fontes do Qt cerca de 102 MB).

**Para atualizar:** monte outra imagem com outra tag (passo 3), troque a tag em **General**, depois **Redeploy**. Ou, de uma vez, `node tools/engine-probe/deploy-coolify.mjs`: ele faz os três passos pela API do Coolify e confere o site. Lê a configuração de `~/.config/notavia/coolify.env` (fora do repositório: `COOLIFY_URL`, `COOLIFY_TOKEN` com write e deploy, `COOLIFY_APP_UUID`, `IMAGE`, `SITE_URL`). Desde 2026-11-07 os agentes rodam esse script ao terminar cada item que muda o site (`docs/PARIDADE.md`, "Modo automático", passo 4b).

**Depois:** diga ao agente o endereço do repositório público, que vai para a página do código-fonte (item 3f).

# Landing page (desligada)

**Desde a L57 (2026-12-17) a landing é publicada no Cloudflare Pages** (`node landing/deploy-pages.mjs`, `docs/PUBLICAR.md`). **O recurso do Coolify está desligado desde 2026-12-23**, a pedido do usuário: parado (`POST /applications/<uuid>/stop?docker_cleanup=false`), não apagado. O que segue vale para voltar a ele: ligar o recurso (**Start** no painel), publicar com `node landing/deploy-coolify.mjs` e apontar `melodraft.com` e `www` de novo para o servidor, no DNS do Cloudflare, sem proxy. Os cabeçalhos estão em dois lugares, iguais: o `landing/Caddyfile` daqui e o `landing/scripts/pages.mjs` do Pages; ao mudar um, mudar o outro. E a página `privacy` diz que quem entrega o site é o Cloudflare (`privacy.delivery`): se a reserva virar o caminho de sempre, o texto muda.

A página de entrada (`landing/`, ver `docs/LANDING.md`) é um recurso separado do app no Coolify: landing em `https://melodraft.com`, app em `https://app.melodraft.com`. Como o app, a imagem é montada neste computador e o Coolify a baixa do registro (recurso **Docker Image**).

A imagem (`landing/Dockerfile`) monta o site com `npm run build:release`, que **para** sem `SITE_URL`, `PUBLIC_APP_URL` e `PUBLIC_SOURCE_URL` (o repositório do projeto no GitHub) reais (https, nem `.example` nem `localhost`), e o serve com o Caddy na porta 8080, por http: as páginas, o CSS, o `robots.txt` e o sitemap vão em Brotli (ou gzip), das cópias feitas no build (`landing/scripts/precompress.mjs`); os arquivos de `/_astro/` (nome com hash) com cache de um ano, `immutable`; as imagens de `/og/` e o ícone com cache de um dia; as páginas com `no-cache` (o navegador confere de novo, e uma publicação nova aparece logo). Endereço que não existe responde **404** com a página 404 no idioma do prefixo (`/de/…` em alemão; sem prefixo conhecido, inglês), também em Brotli; os arquivos da própria 404 (`/404/`, `/<idioma>/404/`) pedidos pelo nome também respondem 404. Toda resposta leva os cabeçalhos de segurança (`Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options`, `Permissions-Policy` e outros); a CSP é feita no build, dos próprios arquivos (`landing/scripts/csp.mjs`). Cerca de 90 MB.

**Registros de acesso:** o Caddy da imagem não grava linha por pedido (nem endereço, nem hora, nem página): o `Caddyfile` não tem `log`, e o `docker logs` só mostra a partida. O Traefik que o Coolify gera também não liga o `--accesslog` (só em modo de desenvolvimento do próprio Coolify), e a configuração deste servidor foi conferida em 2026-12-16, sem `--accesslog` (Coolify 4.7.11, `GET /api/v1/servers/<uuid>/proxy`; também em **Servers → Proxy**). Se um dos dois passar a guardar, diga isso na página `privacy` (`privacy.rest`, nos sete idiomas).

## Uma vez

1. No Coolify, **+ New** → **Docker Image**, no mesmo projeto do app. **Image Name**: o nome da imagem no registro (por exemplo `docker.io/<usuario>/melodraft-landing`); **Tag**: qualquer uma (o script troca). **Save**.
2. Em **General**: **Ports Exposes** `8080`, **Port Mappings** vazio, **Domains** `https://melodraft.com` (com o DNS apontando para o servidor).
3. Em **Advanced**, desmarque **Enable gzip compression** (o site já manda as cópias compactadas).
4. **Health check:** ligado, host `127.0.0.1`, caminho `/`, porta `8080`.
5. Crie `~/.config/notavia/coolify-landing.env` (fora do repositório, nunca no Git):

   ```
   COOLIFY_URL=https://<seu coolify>
   COOLIFY_TOKEN=<token com write e deploy>
   COOLIFY_APP_UUID=<uuid do recurso da landing, no endereço da página dele>
   IMAGE=docker.io/<usuario>/melodraft-landing
   SITE_URL=https://melodraft.com
   PUBLIC_APP_URL=https://app.melodraft.com
   PUBLIC_SOURCE_URL=https://github.com/maxueljunior/MelodraftScore
   PUBLIC_GA_ID=G-XXXXXXXXXX
   ```

   Sem `PUBLIC_GA_ID`, a landing sai sem banner de cookies e sem Analytics.

## Para publicar

O push no `main` não usa mais este caminho. À mão: `node landing/deploy-coolify.mjs` (tag padrão: o commit curto, com `-dirty` se houver mudança em `landing/`). Ele confere as variáveis, monta e envia a imagem (`linux/amd64`; outra com `PLATFORMS`), troca a tag no Coolify, faz o deploy, espera e confere o site de fora: as páginas respondem 200 em Brotli com o `canonical` no `SITE_URL`, o CSS com cache `immutable`, um endereço inexistente com 404 e a página no idioma certo, o `robots.txt` e o sitemap com o endereço certo, e os cabeçalhos de segurança em todos. Se o painel não responder, tenta até três vezes e diz o motivo; sai com o código 75 quando não o alcançou e nada mudou no Coolify (pode ser rodado de novo, de outra máquina). Por último, avisa o IndexNow (Bing e outros) dos endereços do sitemap; se o aviso falhar, só mostra o motivo. Para ver o que seria enviado, sem enviar: `node landing/deploy-coolify.mjs --indexnow https://melodraft.com` (com `--send` no fim, envia).

**Testar aqui, sem publicar:**

```sh
docker build --build-arg SITE_URL=https://melodraft-test.invalid --build-arg PUBLIC_APP_URL=https://app.melodraft-test.invalid --build-arg PUBLIC_SOURCE_URL=https://source.melodraft-test.invalid -t melodraft-landing:test landing
docker run -d --name melodraft-landing-check -p 18080:8080 melodraft-landing:test
node landing/deploy-coolify.mjs --check http://127.0.0.1:18080 https://melodraft-test.invalid
docker rm -f melodraft-landing-check && docker rmi melodraft-landing:test
```
